// kit:kit-ipc@1.1.0 — library file, do not edit. Update with: kit update kit-ipc
//! Development bridge: run the real Rust commands for the UI in a plain browser.

use std::error::Error;
use std::fs;
use std::io::{self, Write};
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, mpsc};
use std::thread;
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::Value;
use tiny_http::{Header, Method, Request, Response, Server};

use crate::AppError;

type Dispatch = dyn Fn(&str, Value) -> Result<Value, AppError> + Send + Sync;

/// Events published to browser listeners. Subscribers get only events after they connect.
#[derive(Clone, Default)]
pub struct Events {
    senders: Arc<Mutex<Vec<mpsc::Sender<String>>>>,
}

impl Events {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn publish(&self, payload: impl Into<String>) {
        let payload = payload.into();
        let mut senders = self
            .senders
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        senders.retain(|sender| sender.send(payload.clone()).is_ok());
    }

    fn subscribe(&self) -> mpsc::Receiver<String> {
        let (sender, receiver) = mpsc::channel();
        self.senders
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .push(sender);
        receiver
    }
}

/// Serves the bridge on a loopback address. `dispatch` gets a command name and its arguments.
pub fn serve<A: Into<String>>(
    addr: A,
    dispatch: impl Fn(&str, Value) -> Result<Value, AppError> + Send + Sync + 'static,
    events: Events,
) -> Result<(), Box<dyn Error + Send + Sync>> {
    let address: SocketAddr = addr
        .into()
        .parse()
        .map_err(|cause| io::Error::new(io::ErrorKind::InvalidInput, cause))?;
    if !address.ip().is_loopback() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "the bridge only binds 127.0.0.1",
        )
        .into());
    }
    let server = Server::http(address)?;
    // An app that set its own subscriber keeps it.
    let _ = tracing::subscriber::set_global_default(StderrLog);
    serve_on(server, dispatch, events);
    Ok(())
}

/// Writes errors to the terminal, so the reference a person is shown leads somewhere.
struct StderrLog;

impl tracing::Subscriber for StderrLog {
    fn enabled(&self, metadata: &tracing::Metadata<'_>) -> bool {
        *metadata.level() <= tracing::Level::WARN
    }

    fn new_span(&self, _: &tracing::span::Attributes<'_>) -> tracing::span::Id {
        tracing::span::Id::from_u64(1)
    }

    fn record(&self, _: &tracing::span::Id, _: &tracing::span::Record<'_>) {}

    fn record_follows_from(&self, _: &tracing::span::Id, _: &tracing::span::Id) {}

    fn event(&self, event: &tracing::Event<'_>) {
        struct Line(String);
        impl tracing::field::Visit for Line {
            fn record_debug(&mut self, field: &tracing::field::Field, value: &dyn std::fmt::Debug) {
                self.0.push_str(&format!(" {field}={value:?}"));
            }
        }
        let mut line = Line(event.metadata().level().to_string());
        event.record(&mut line);
        eprintln!("{}", line.0);
    }

    fn enter(&self, _: &tracing::span::Id) {}

    fn exit(&self, _: &tracing::span::Id) {}
}

fn serve_on(
    server: Server,
    dispatch: impl Fn(&str, Value) -> Result<Value, AppError> + Send + Sync + 'static,
    events: Events,
) {
    let dispatch: Arc<Dispatch> = Arc::new(dispatch);
    for request in server.incoming_requests() {
        let dispatch = Arc::clone(&dispatch);
        let events = events.clone();
        thread::spawn(move || handle(request, dispatch.as_ref(), &events));
    }
}

fn handle(mut request: Request, dispatch: &Dispatch, events: &Events) {
    let method = request.method().clone();
    let url = request.url().to_string();

    if !is_local(&request) {
        respond_text(request, 403, "not a local address");
        return;
    }

    if method == Method::Post && url == "/invoke" {
        if !has_guard(&request) {
            respond_text(request, 403, "not from the dev UI");
            return;
        }
        let mut body = String::new();
        if request.as_reader().read_to_string(&mut body).is_err() {
            respond_text(request, 400, "cannot read the request body");
            return;
        }
        let parsed: Value = match serde_json::from_str(&body) {
            Ok(value) => value,
            Err(error) => {
                respond_text(request, 400, &format!("bad request: {error}"));
                return;
            }
        };
        let Some(command) = parsed.get("cmd").and_then(Value::as_str) else {
            respond_text(request, 400, "missing command");
            return;
        };
        let args = parsed.get("args").cloned().unwrap_or(Value::Null);
        match dispatch(command, args) {
            Ok(value) => respond_json(request, 200, &value),
            Err(error) => {
                respond_json(
                    request,
                    400,
                    &serde_json::to_value(error).unwrap_or(Value::Null),
                );
            }
        }
        return;
    }

    if method == Method::Post && url == "/upload" {
        if !has_guard(&request) {
            respond_text(request, 403, "not from the dev UI");
            return;
        }
        let filename = request
            .headers()
            .iter()
            .find(|header| {
                header
                    .field
                    .as_str()
                    .as_str()
                    .eq_ignore_ascii_case("x-kit-filename")
            })
            .map(|header| header.value.as_str().to_string())
            .unwrap_or_else(|| "upload".to_string());
        let mut body = Vec::new();
        if request.as_reader().read_to_end(&mut body).is_err() {
            respond_text(request, 400, "cannot read the uploaded file");
            return;
        }
        match save_upload(&filename, &body) {
            Ok(path) => respond_json(request, 200, &serde_json::json!({ "path": path })),
            Err(error) => respond_text(request, 500, &format!("cannot store upload: {error}")),
        }
        return;
    }

    if method == Method::Get && url == "/events" {
        stream_events(request, events);
        return;
    }

    respond_text(request, 404, "not found");
}

fn save_upload(filename: &str, body: &[u8]) -> io::Result<String> {
    let dir = std::env::temp_dir().join("kit-bridge-uploads");
    fs::create_dir_all(&dir)?;
    let safe = Path::new(filename)
        .file_name()
        .and_then(|name| name.to_str())
        .filter(|name| !name.is_empty())
        .unwrap_or("upload");
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    let path: PathBuf = dir.join(format!("{}-{nanos}-{safe}", std::process::id()));
    fs::write(&path, body)?;
    Ok(path.to_string_lossy().into_owned())
}

/// Whether the page that asks was loaded from this machine. A site elsewhere can point its
/// own name at 127.0.0.1 (DNS rebinding) and would then be same-origin with the bridge, but
/// the name it used is still in `Host`, and in `Origin` behind the dev server's proxy.
fn is_local(request: &Request) -> bool {
    let value = |name: &str| {
        request
            .headers()
            .iter()
            .find(|header| header.field.as_str().as_str().eq_ignore_ascii_case(name))
            .map(|header| header.value.as_str())
    };
    value("host").is_some_and(is_local_host)
        && value("origin").is_none_or(|origin| {
            origin == "tauri://localhost"
                || origin
                    .split_once("://")
                    .is_some_and(|(_, host)| is_local_host(host))
        })
}

fn is_local_host(host: &str) -> bool {
    let name = match host.strip_prefix('[') {
        Some(rest) => rest.split(']').next().unwrap_or_default(),
        None => host.split(':').next().unwrap_or_default(),
    };
    name.eq_ignore_ascii_case("localhost")
        || name
            .parse::<std::net::IpAddr>()
            .is_ok_and(|address| address.is_loopback())
}

fn has_guard(request: &Request) -> bool {
    request.headers().iter().any(|header| {
        header
            .field
            .as_str()
            .as_str()
            .eq_ignore_ascii_case("x-kit-bridge")
            && header.value.as_str() == "1"
    })
}

fn stream_events(request: Request, events: &Events) {
    let receiver = events.subscribe();
    let mut writer = request.into_writer();
    let headers = b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: keep-alive\r\n\r\n";
    if writer
        .write_all(headers)
        .and_then(|()| writer.flush())
        .is_err()
    {
        return;
    }
    for payload in receiver {
        let frame = format!("data: {payload}\n\n");
        if writer
            .write_all(frame.as_bytes())
            .and_then(|()| writer.flush())
            .is_err()
        {
            break;
        }
    }
}

fn respond_json(request: Request, status: u16, value: &Value) {
    let data = serde_json::to_vec(value).unwrap_or_else(|_| b"null".to_vec());
    respond(request, status, "application/json", data);
}

fn respond_text(request: Request, status: u16, text: &str) {
    respond(request, status, "text/plain", text.as_bytes().to_vec());
}

fn respond(request: Request, status: u16, content_type: &str, data: Vec<u8>) {
    let mut response = Response::from_data(data).with_status_code(status);
    if let Some(header) = header("Content-Type", content_type) {
        response.add_header(header);
    }
    let _ = request.respond(response);
}

fn header(name: &str, value: &str) -> Option<Header> {
    Header::from_bytes(name.as_bytes(), value.as_bytes()).ok()
}

#[cfg(test)]
mod tests {
    #![allow(clippy::expect_used, clippy::unwrap_used)]

    use std::io::{Read, Write};
    use std::net::{Shutdown, TcpStream};
    use std::time::Duration;

    use super::*;

    fn start() -> (SocketAddr, Events) {
        let server = Server::http("127.0.0.1:0").expect("test server binds");
        let address = server
            .server_addr()
            .to_ip()
            .expect("test server has an address");
        let events = Events::new();
        let server_events = events.clone();
        thread::spawn(move || {
            serve_on(
                server,
                |command, args| {
                    if command == "echo" {
                        Ok(args)
                    } else {
                        Err(AppError::unavailable("unknown test command"))
                    }
                },
                server_events,
            );
        });
        (address, events)
    }

    fn request(address: SocketAddr, raw: &str) -> String {
        let mut stream = TcpStream::connect(address).expect("connect to bridge");
        stream
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        stream.write_all(raw.as_bytes()).expect("write request");
        stream.shutdown(Shutdown::Write).ok();
        let mut response = String::new();
        stream.read_to_string(&mut response).expect("read response");
        response
    }

    #[test]
    fn refuses_a_command_without_the_header() {
        let (address, _) = start();
        let response = request(
            address,
            "POST /invoke HTTP/1.1\r\nHost: localhost\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}",
        );
        assert!(response.starts_with("HTTP/1.1 403"));
        assert!(response.contains("not from the dev UI"));
    }

    #[test]
    fn answers_a_command_with_the_header() {
        let (address, _) = start();
        let body = r#"{"cmd":"echo","args":{"value":7}}"#;
        let response = request(
            address,
            &format!(
                "POST /invoke HTTP/1.1\r\nHost: localhost\r\nX-Kit-Bridge: 1\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            ),
        );
        assert!(response.starts_with("HTTP/1.1 200"), "{response}");
        assert!(response.contains(r#"{"value":7}"#), "{response}");
    }

    #[test]
    fn refuses_a_page_from_elsewhere() {
        let (address, _) = start();
        let body = r#"{"cmd":"echo","args":{}}"#;
        let status = |headers: &str| {
            request(
                address,
                &format!(
                    "POST /invoke HTTP/1.1\r\n{headers}X-Kit-Bridge: 1\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                ),
            )
        };
        for headers in [
            "Host: evil.example\r\n",
            "Host: localhost.evil.example:5373\r\n",
            "Host: 127.0.0.1.evil.example\r\n",
            "Host: localhost\r\nOrigin: http://evil.example\r\n",
            "Host: localhost\r\nOrigin: null\r\n",
            "",
        ] {
            assert!(status(headers).starts_with("HTTP/1.1 403"), "{headers}");
        }
        for headers in [
            "Host: localhost:5373\r\n",
            "Host: 127.0.0.1:80\r\nOrigin: http://localhost:5373\r\n",
            "Host: [::1]:5373\r\n",
        ] {
            assert!(status(headers).starts_with("HTTP/1.1 200"), "{headers}");
        }
        let events = request(
            address,
            "GET /events HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n",
        );
        assert!(events.starts_with("HTTP/1.1 403"), "{events}");
    }

    #[test]
    fn streams_published_events() {
        let (address, events) = start();
        let mut stream = TcpStream::connect(address).expect("connect to bridge");
        stream
            .set_read_timeout(Some(Duration::from_secs(2)))
            .unwrap();
        stream
            .write_all(b"GET /events HTTP/1.1\r\nHost: localhost\r\nConnection: keep-alive\r\n\r\n")
            .expect("write events request");
        stream.shutdown(Shutdown::Write).ok();

        let mut headers = Vec::new();
        let mut buffer = [0_u8; 256];
        while !headers.windows(4).any(|window| window == b"\r\n\r\n") {
            let read = stream.read(&mut buffer).expect("read event headers");
            assert!(read > 0, "event stream closed before its headers");
            headers.extend_from_slice(&buffer[..read]);
        }
        events.publish("hello");

        let mut body = String::new();
        while !body.contains("data: hello") {
            let read = stream.read(&mut buffer).expect("read event");
            assert!(read > 0, "event stream closed before its event");
            body.push_str(&String::from_utf8_lossy(&buffer[..read]));
        }
        assert!(body.contains("data: hello"));
    }

    #[test]
    fn only_binds_loopback() {
        let error = serve("0.0.0.0:0", |_, _| Ok(Value::Null), Events::new())
            .expect_err("rejects a public bind");
        assert!(error.to_string().contains("127.0.0.1"));
    }
}
