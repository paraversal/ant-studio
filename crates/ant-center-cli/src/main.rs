#![allow(clippy::too_many_arguments)]
//! `ant`: the shared command line for Ant Studio.
//!
//! One envelope, one set of exit codes, no deadlines. Agents use `ant --agent-help`,
//! `ant schema --json` and `--json`; people get short readable output.

use std::fs;
use std::io::{self, IsTerminal, Read, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::sync::Arc;

use ant_center_core::{
    EdgeStyle, Status, Tone, default_edge_kinds, default_node_kinds, slugify, validate_slug,
};
use ant_center_platform::SystemClock;
use ant_center_service::{ExportDocument, NodeFilter, NodePatch, Service, StatusDto};
use clap::{Args, Parser, Subcommand};
use kit_ipc::{AppError, ErrorCode};
use serde_json::{Value, json};

const AGENT_HELP: &str = r#"ANT STUDIO — AGENT HELP

Use `ant --json` for one object on stdout. Run `ant --agent-help` and
`ant schema --json` before changing a graph.

CONVENTIONS
- A project is a repo. Run `ant init` inside it; it is idempotent.
- Nodes are keyed by lowercase slugs unique in their project. Use `ant node set`
  for an idempotent upsert; `ant node add` refuses an existing key.
- Kinds and statuses belong to the project. Use the project's kinds before adding one;
  mention any new kind in your reply.
- Update statuses instead of duplicating nodes.
- Edges are directed and added only for a real constraint, containment or evidence trail:
  `blocks` goes from blocker to blocked; `depends-on` goes from dependent to dependency.
- There are no deadlines. Do not add due or start dates; use status and edges.
- Pass `--actor agent:<name>` (or set ANT_ACTOR) and report the keys you created or changed.
- Never mass-delete. `ant project rm`, `ant node rm` and `ant import --replace` need --yes.

EXAMPLES
  ant init --name "Example"
  ant node set v1-schema --kind milestone --title "v1 schema" --status active
  ant node set spike-layout --kind spike --title "Graph layout" --status exploring
  ant node set decision-layout --kind decision --title "Layered layout" --status proposed
  ant edge add spike-layout decision-layout --kind informs --note "settles the layer pass"
  ant edge add v1-schema decision-layout --kind depends-on
  ant node status decision-layout accepted
  ant next --json
"#;

#[derive(Parser, Debug)]
#[command(
    version,
    about = "Ant Studio's graph, from a terminal",
    disable_help_subcommand = true,
    after_help = "Run `ant --agent-help` for the agent contract."
)]
struct Cli {
    /// One JSON object on stdout; no prose.
    #[arg(long, global = true)]
    json: bool,
    /// The project slug; otherwise ANT_PROJECT, the longest matching path, or the only project.
    #[arg(long, global = true)]
    project: Option<String>,
    /// Override the data directory.
    #[arg(long, global = true)]
    data_dir: Option<PathBuf>,
    /// Who is writing: cli, agent:<name>, app.
    #[arg(long, global = true, env = "ANT_ACTOR", default_value = "cli")]
    actor: String,
    /// Print the agent contract and exit.
    #[arg(long, global = true)]
    agent_help: bool,
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand, Debug)]
enum Command {
    /// Create the project for this repo, or print the existing one.
    Init(InitArgs),
    /// Projects.
    Project(ProjectArgs),
    /// Node kinds.
    Kind(KindArgs),
    /// Edge kinds.
    EdgeKind(EdgeKindArgs),
    /// Nodes.
    Node(NodeArgs),
    /// Directed edges.
    Edge(EdgeArgs),
    /// The whole project graph.
    Graph,
    /// Current project, counts and attention.
    Status,
    /// Nodes whose status tone is warning or danger.
    Next,
    /// Recent events.
    Log(LogArgs),
    /// Data health.
    Doctor,
    /// Write a consistent SQLite backup (keeps 7 newest in backups/).
    Backup(BackupArgs),
    /// Export projects, kinds, nodes and edges as versioned JSON.
    Export(ExportArgs),
    /// Replace current data from an exported JSON document.
    Import(ImportArgs),
    /// Open or focus the Ant Studio desktop app.
    Open,
    /// Data directory and database path.
    Path,
    /// Machine-readable schema and defaults.
    Schema,
}

#[derive(Args, Debug)]
struct InitArgs {
    #[arg(long)]
    slug: Option<String>,
    #[arg(long)]
    name: Option<String>,
    /// Defaults to the current directory.
    #[arg(long)]
    path: Option<PathBuf>,
}

#[derive(Args, Debug)]
struct ProjectArgs {
    #[command(subcommand)]
    command: ProjectCommand,
}

#[derive(Subcommand, Debug)]
enum ProjectCommand {
    /// List projects.
    List {
        #[arg(long)]
        include_archived: bool,
    },
    /// Show one project.
    Show { slug: Option<String> },
    /// Add a project.
    Add {
        slug: String,
        #[arg(long)]
        name: Option<String>,
        #[arg(long)]
        path: Option<PathBuf>,
        #[arg(long, default_value = "")]
        description: String,
    },
    /// Edit a project's name, path or description.
    Update {
        #[arg(default_value = None)]
        slug: Option<String>,
        #[arg(long)]
        name: Option<String>,
        #[arg(long)]
        path: Option<PathBuf>,
        #[arg(long)]
        description: Option<String>,
    },
    /// Archive a project.
    Archive { slug: Option<String> },
    /// Restore an archived project.
    Unarchive { slug: Option<String> },
    /// Delete a project and all of its graph.
    Rm {
        slug: Option<String>,
        #[arg(long)]
        yes: bool,
    },
    /// Discover repo folders under a directory and add confirmed ones.
    Discover {
        dir: PathBuf,
        #[arg(long)]
        yes: bool,
        #[arg(long = "pick")]
        picks: Vec<String>,
    },
}

#[derive(Args, Debug)]
struct KindArgs {
    #[command(subcommand)]
    command: KindCommand,
}

#[derive(Subcommand, Debug)]
enum KindCommand {
    List,
    Add {
        slug: String,
        #[arg(long)]
        label: Option<String>,
        #[arg(long, default_value = "circle")]
        icon: String,
        /// Repeat `id:tone`, with tone neutral, active, warning, danger or done.
        #[arg(long = "status")]
        statuses: Vec<String>,
        #[arg(long)]
        default: Option<String>,
        #[arg(long, default_value_t = 100)]
        position: i64,
    },
    Update {
        slug: String,
        #[arg(long)]
        label: Option<String>,
        #[arg(long)]
        icon: Option<String>,
        #[arg(long = "status")]
        statuses: Option<Vec<String>>,
        #[arg(long)]
        default: Option<String>,
        #[arg(long)]
        position: Option<i64>,
    },
    Rm {
        slug: String,
    },
}

#[derive(Args, Debug)]
struct EdgeKindArgs {
    #[command(subcommand)]
    command: EdgeKindCommand,
}

#[derive(Subcommand, Debug)]
enum EdgeKindCommand {
    List,
    Add {
        slug: String,
        #[arg(long)]
        label: Option<String>,
        #[arg(long)]
        inverse_label: Option<String>,
        #[arg(long, default_value = "solid")]
        style: String,
        #[arg(long, default_value_t = 100)]
        position: i64,
    },
    Update {
        slug: String,
        #[arg(long)]
        label: Option<String>,
        #[arg(long)]
        inverse_label: Option<String>,
        #[arg(long)]
        style: Option<String>,
        #[arg(long)]
        position: Option<i64>,
    },
    Rm {
        slug: String,
    },
}

#[derive(Args, Debug)]
struct NodeArgs {
    #[command(subcommand)]
    command: NodeCommand,
}

#[derive(Subcommand, Debug)]
enum NodeCommand {
    /// List nodes, optionally filtered.
    List {
        #[arg(long)]
        kind: Option<String>,
        #[arg(long)]
        status: Option<String>,
        #[arg(long)]
        attention: bool,
    },
    /// Show one node.
    Show { key: String },
    /// Add a node; refuses an existing key.
    Add(NodeWrite),
    /// Create or update; only the flags passed change.
    Set(NodeWrite),
    /// Set one status.
    Status { key: String, status: String },
    /// Delete a node and its edges.
    Rm {
        key: String,
        #[arg(long)]
        yes: bool,
    },
}

#[derive(Args, Debug)]
struct NodeWrite {
    key: String,
    #[arg(long)]
    kind: Option<String>,
    #[arg(long)]
    title: Option<String>,
    #[arg(long)]
    body: Option<String>,
    #[arg(long)]
    body_file: Option<PathBuf>,
    #[arg(long)]
    status: Option<String>,
    #[arg(long)]
    x: Option<f64>,
    #[arg(long)]
    y: Option<f64>,
}

#[derive(Args, Debug)]
struct EdgeArgs {
    #[command(subcommand)]
    command: EdgeCommand,
}

#[derive(Subcommand, Debug)]
enum EdgeCommand {
    List,
    Add {
        from: String,
        to: String,
        #[arg(long, default_value = "depends-on")]
        kind: String,
        #[arg(long, default_value = "")]
        note: String,
    },
    Rm {
        from: String,
        to: String,
        #[arg(long)]
        kind: String,
    },
}

#[derive(Args, Debug)]
struct LogArgs {
    #[arg(long, default_value_t = 20)]
    limit: i64,
}

#[derive(Args, Debug)]
struct BackupArgs {
    /// Destination file (defaults to backups/ant-<UTC>.db in the data directory).
    #[arg(long)]
    out: Option<PathBuf>,
}

#[derive(Args, Debug)]
struct ExportArgs {
    /// Destination JSON file (defaults to stdout).
    #[arg(long)]
    out: Option<PathBuf>,
}

#[derive(Args, Debug)]
struct ImportArgs {
    /// JSON file created by `ant export` (or `-` for stdin).
    file: PathBuf,
    /// Replace existing database contents cleanly in one transaction.
    #[arg(long)]
    replace: bool,
    /// Confirm replacing existing data.
    #[arg(long)]
    yes: bool,
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    if cli.agent_help {
        println!("{AGENT_HELP}");
        return ExitCode::SUCCESS;
    }
    let json = cli.json;
    match run(cli) {
        Ok(value) => {
            if json {
                println!("{}", json!({ "ok": true, "data": value }));
            } else {
                print_human(&value);
            }
            ExitCode::SUCCESS
        }
        Err(error) => {
            let code = exit_code(error.code);
            if json {
                println!(
                    "{}",
                    json!({
                        "ok": false,
                        "error": {
                            "code": code_name(error.code),
                            "message": error.message,
                            "details": error.details,
                        }
                    })
                );
            } else {
                eprintln!("ant: {}", error.message);
            }
            ExitCode::from(code)
        }
    }
}

fn run(cli: Cli) -> Result<Value, AppError> {
    let command = cli.command.unwrap_or(Command::Status);
    if matches!(command, Command::Open) {
        return open_app();
    }
    let data_dir = match cli.data_dir {
        Some(dir) => dir,
        None => ant_center_platform::data_dir().map_err(AppError::internal)?,
    };
    let service = Service::open(&data_dir, Arc::new(SystemClock))?;
    let actor = cli.actor.as_str();
    match command {
        Command::Init(args) => init(&service, &data_dir, args, actor),
        Command::Project(args) => project(&service, &cli.project, args, actor, cli.json),
        Command::Kind(args) => kind(&service, &cli.project, args, actor),
        Command::EdgeKind(args) => edge_kind(&service, &cli.project, args, actor),
        Command::Node(args) => node(&service, &cli.project, args, actor),
        Command::Edge(args) => edge(&service, &cli.project, args, actor),
        Command::Graph => {
            let slug = resolve(&service, &cli.project)?;
            Ok(json!(service.graph(&slug)?))
        }
        Command::Status => {
            let slug = resolve(&service, &cli.project)?;
            let project = service.project(&slug)?;
            let attention = service.attention(Some(&slug))?;
            Ok(json!({
                "project": project,
                "attention": attention,
                "database": service.database_path(),
            }))
        }
        Command::Next => Ok(json!(service.next()?)),
        Command::Log(args) => {
            let slug = if cli.project.is_some() {
                Some(resolve(&service, &cli.project)?)
            } else {
                None
            };
            Ok(json!(service.events(slug.as_deref(), args.limit)?))
        }
        Command::Doctor => Ok(json!(service.doctor()?)),
        Command::Backup(args) => Ok(json!(service.backup(args.out.as_deref())?)),
        Command::Export(args) => {
            let slug = match cli.project.as_deref() {
                Some(explicit) => Some(resolve(&service, &Some(explicit.to_string()))?),
                None => None,
            };
            let document = service.export(slug.as_deref())?;
            if let Some(out) = args.out {
                if let Some(parent) = out.parent().filter(|p| !p.as_os_str().is_empty()) {
                    fs::create_dir_all(parent).map_err(AppError::internal)?;
                }
                let encoded =
                    serde_json::to_string_pretty(&document).map_err(AppError::internal)?;
                fs::write(&out, format!("{encoded}\n")).map_err(AppError::internal)?;
                let nodes: usize = document.projects.iter().map(|p| p.nodes.len()).sum();
                let edges: usize = document.projects.iter().map(|p| p.edges.len()).sum();
                return Ok(json!({
                    "out": out,
                    "projects": document.projects.len(),
                    "nodes": nodes,
                    "edges": edges,
                }));
            }
            Ok(json!(document))
        }
        Command::Import(args) => {
            if !args.replace || !args.yes {
                return Err(validation(
                    "import requires --replace --yes because it replaces existing data",
                ));
            }
            let raw = read_body(&args.file)?;
            let document: ExportDocument = serde_json::from_str(&raw)
                .map_err(|error| validation(format!("invalid export JSON: {error}")))?;
            Ok(json!(service.import(
                &document,
                args.replace,
                args.yes,
                actor
            )?))
        }
        Command::Open => unreachable!(),
        Command::Path => Ok(json!({
            "dataDir": service.data_dir(),
            "database": service.database_path(),
        })),
        Command::Schema => Ok(schema(&service, &data_dir)),
    }
}

fn init(
    service: &Service,
    data_dir: &Path,
    args: InitArgs,
    actor: &str,
) -> Result<Value, AppError> {
    let cwd = std::env::current_dir().map_err(AppError::internal)?;
    let path = args.path.unwrap_or(cwd);
    let path = fs::canonicalize(&path).unwrap_or(path);
    let slug = args
        .slug
        .or_else(|| path.file_name().and_then(|name| name.to_str()).map(slugify))
        .unwrap_or_else(|| "project".to_string());
    let slug = validate_slug(&slug).map_err(|error| AppError {
        code: ErrorCode::Validation,
        message: error.to_string(),
        details: None,
        retryable: false,
    })?;
    for project in service.projects(true)? {
        if project.slug == slug {
            return Ok(json!(project));
        }
        if project.path.as_deref() == Some(path.to_string_lossy().as_ref()) {
            return Ok(json!(project));
        }
    }
    let name = args.name.unwrap_or_else(|| title_from_slug(&slug));
    let project = service.create_project(
        &slug,
        &name,
        Some(path.to_string_lossy().as_ref()),
        "",
        actor,
    )?;
    let _ = data_dir;
    Ok(json!(project))
}

fn project(
    service: &Service,
    explicit: &Option<String>,
    args: ProjectArgs,
    actor: &str,
    json_mode: bool,
) -> Result<Value, AppError> {
    match args.command {
        ProjectCommand::List { include_archived } => Ok(json!(service.projects(include_archived)?)),
        ProjectCommand::Show { slug } => {
            let slug = match slug {
                Some(slug) => slug,
                None => resolve(service, explicit)?,
            };
            Ok(json!(service.project(&slug)?))
        }
        ProjectCommand::Add {
            slug,
            name,
            path,
            description,
        } => {
            let name = name.unwrap_or_else(|| title_from_slug(&slug));
            let path = path.map(|path| path.to_string_lossy().into_owned());
            Ok(json!(service.create_project(
                &slug,
                &name,
                path.as_deref(),
                &description,
                actor,
            )?))
        }
        ProjectCommand::Update {
            slug,
            name,
            path,
            description,
        } => {
            let slug = match slug {
                Some(slug) => slug,
                None => resolve(service, explicit)?,
            };
            let current = service.project(&slug)?;
            let name = name.unwrap_or(current.name);
            let path = match path {
                Some(path) => Some(path.to_string_lossy().into_owned()),
                None => current.path,
            };
            let description = description.unwrap_or(current.description);
            Ok(json!(service.update_project(
                &slug,
                &name,
                path.as_deref(),
                &description,
                actor,
            )?))
        }
        ProjectCommand::Archive { slug } => {
            let slug = match slug {
                Some(slug) => slug,
                None => resolve(service, explicit)?,
            };
            Ok(json!(service.archive_project(&slug, true, actor)?))
        }
        ProjectCommand::Unarchive { slug } => {
            let slug = match slug {
                Some(slug) => slug,
                None => resolve(service, explicit)?,
            };
            Ok(json!(service.archive_project(&slug, false, actor)?))
        }
        ProjectCommand::Rm { slug, yes } => {
            let slug = match slug {
                Some(slug) => slug,
                None => resolve(service, explicit)?,
            };
            service.delete_project(&slug, yes, actor)?;
            Ok(json!({ "deleted": slug }))
        }
        ProjectCommand::Discover { dir, yes, picks } => {
            let candidates = service.discover_projects(dir.to_string_lossy().as_ref())?;
            if !yes && picks.is_empty() && (json_mode || !io::stdin().is_terminal()) {
                return Ok(json!({ "candidates": candidates, "created": [] }));
            }
            let mut created = Vec::new();
            for candidate in &candidates {
                let confirmed = if !picks.is_empty() {
                    picks.iter().any(|pick| pick == &candidate.slug)
                } else if yes {
                    true
                } else {
                    eprint!(
                        "Add {} ({}, {})? [y/N] ",
                        candidate.name, candidate.marker, candidate.path
                    );
                    io::stderr().flush().map_err(AppError::internal)?;
                    let mut answer = String::new();
                    io::stdin()
                        .read_line(&mut answer)
                        .map_err(AppError::internal)?;
                    matches!(answer.trim().to_ascii_lowercase().as_str(), "y" | "yes")
                };
                if confirmed {
                    created.push(service.create_project(
                        &candidate.slug,
                        &candidate.name,
                        Some(&candidate.path),
                        "",
                        actor,
                    )?);
                }
            }
            Ok(json!({ "candidates": candidates, "created": created }))
        }
    }
}

fn kind(
    service: &Service,
    explicit: &Option<String>,
    args: KindArgs,
    actor: &str,
) -> Result<Value, AppError> {
    let slug = resolve(service, explicit)?;
    match args.command {
        KindCommand::List => Ok(json!(service.kinds(&slug)?)),
        KindCommand::Add {
            slug: kind_slug,
            label,
            icon,
            statuses,
            default,
            position,
        } => {
            let statuses = parse_statuses(&statuses, true)?;
            let label = label.unwrap_or_else(|| title_from_slug(&kind_slug));
            let default = default.unwrap_or_else(|| {
                statuses
                    .first()
                    .map(|status| status.id.clone())
                    .unwrap_or_default()
            });
            Ok(json!(service.create_kind(
                &slug, &kind_slug, &label, &icon, &statuses, &default, position, actor,
            )?))
        }
        KindCommand::Update {
            slug: kind_slug,
            label,
            icon,
            statuses,
            default,
            position,
        } => {
            let current = service
                .kinds(&slug)?
                .into_iter()
                .find(|kind| kind.slug == kind_slug)
                .ok_or_else(|| not_found(format!("node kind {kind_slug:?} was not found")))?;
            let statuses = match statuses {
                Some(statuses) => parse_statuses(&statuses, true)?,
                None => current
                    .statuses
                    .iter()
                    .map(status_from_dto)
                    .collect::<Result<Vec<_>, _>>()?,
            };
            let label = label.unwrap_or(current.label);
            let icon = icon.unwrap_or(current.icon);
            let default = default.unwrap_or(current.default_status);
            let position = position.unwrap_or(current.position);
            Ok(json!(service.update_kind(
                &slug, &kind_slug, &label, &icon, &statuses, &default, position, actor,
            )?))
        }
        KindCommand::Rm { slug: kind_slug } => {
            service.delete_kind(&slug, &kind_slug, actor)?;
            Ok(json!({ "deleted": kind_slug }))
        }
    }
}

fn edge_kind(
    service: &Service,
    explicit: &Option<String>,
    args: EdgeKindArgs,
    actor: &str,
) -> Result<Value, AppError> {
    let slug = resolve(service, explicit)?;
    match args.command {
        EdgeKindCommand::List => Ok(json!(service.edge_kinds(&slug)?)),
        EdgeKindCommand::Add {
            slug: kind_slug,
            label,
            inverse_label,
            style,
            position,
        } => {
            let label = label.unwrap_or_else(|| title_from_slug(&kind_slug));
            let inverse_label = inverse_label.unwrap_or_else(|| label.clone());
            Ok(json!(service.create_edge_kind(
                &slug,
                &kind_slug,
                &label,
                &inverse_label,
                &style,
                position,
                actor,
            )?))
        }
        EdgeKindCommand::Update {
            slug: kind_slug,
            label,
            inverse_label,
            style,
            position,
        } => {
            let current = service
                .edge_kinds(&slug)?
                .into_iter()
                .find(|kind| kind.slug == kind_slug)
                .ok_or_else(|| not_found(format!("edge kind {kind_slug:?} was not found")))?;
            let label = label.unwrap_or(current.label);
            let inverse_label = inverse_label.unwrap_or(current.inverse_label);
            let style = style.unwrap_or(current.style);
            let position = position.unwrap_or(current.position);
            Ok(json!(service.update_edge_kind(
                &slug,
                &kind_slug,
                &label,
                &inverse_label,
                &style,
                position,
                actor,
            )?))
        }
        EdgeKindCommand::Rm { slug: kind_slug } => {
            service.delete_edge_kind(&slug, &kind_slug, actor)?;
            Ok(json!({ "deleted": kind_slug }))
        }
    }
}

fn node(
    service: &Service,
    explicit: &Option<String>,
    args: NodeArgs,
    actor: &str,
) -> Result<Value, AppError> {
    let slug = resolve(service, explicit)?;
    match args.command {
        NodeCommand::List {
            kind,
            status,
            attention,
        } => Ok(json!(service.nodes(
            &slug,
            &NodeFilter {
                kind,
                status,
                attention,
            },
        )?)),
        NodeCommand::Show { key } => Ok(json!(service.node(&slug, &key)?)),
        NodeCommand::Add(write) => {
            let key = write.key.clone();
            if service.node(&slug, &key).is_ok() {
                return Err(conflict(format!(
                    "node {key:?} already exists; use `node set`"
                )));
            }
            let patch = write.patch()?;
            let (node, _) = service.node_set(&slug, &key, &patch, actor)?;
            Ok(json!(node))
        }
        NodeCommand::Set(write) => {
            let key = write.key.clone();
            let patch = write.patch()?;
            let (node, created) = service.node_set(&slug, &key, &patch, actor)?;
            Ok(json!({ "node": node, "created": created }))
        }
        NodeCommand::Status { key, status } => {
            Ok(json!(service.set_node_status(&slug, &key, &status, actor)?))
        }
        NodeCommand::Rm { key, yes } => {
            if !yes {
                return Err(AppError {
                    code: ErrorCode::Validation,
                    message: "node rm needs --yes".to_string(),
                    details: None,
                    retryable: false,
                });
            }
            service.delete_node(&slug, &key, actor)?;
            Ok(json!({ "deleted": key }))
        }
    }
}

fn edge(
    service: &Service,
    explicit: &Option<String>,
    args: EdgeArgs,
    actor: &str,
) -> Result<Value, AppError> {
    let slug = resolve(service, explicit)?;
    match args.command {
        EdgeCommand::List => Ok(json!(service.edges(&slug)?)),
        EdgeCommand::Add {
            from,
            to,
            kind,
            note,
        } => {
            let (edge, created) = service.edge_add(&slug, &from, &to, &kind, &note, actor)?;
            Ok(json!({ "edge": edge, "created": created }))
        }
        EdgeCommand::Rm { from, to, kind } => {
            service.edge_remove(&slug, &from, &to, &kind, actor)?;
            Ok(json!({ "deleted": { "from": from, "to": to, "kind": kind } }))
        }
    }
}

fn schema(service: &Service, data_dir: &Path) -> Value {
    let node_kinds = default_node_kinds()
        .into_iter()
        .map(|kind| {
            json!({
                "slug": kind.slug,
                "label": kind.label,
                "icon": kind.icon,
                "statuses": kind.statuses.iter().map(status_json).collect::<Vec<_>>(),
                "defaultStatus": kind.default_status,
                "position": kind.position,
            })
        })
        .collect::<Vec<_>>();
    let edge_kinds = default_edge_kinds()
        .into_iter()
        .map(|kind| {
            json!({
                "slug": kind.slug,
                "label": kind.label,
                "inverseLabel": kind.inverse_label,
                "style": match kind.style { EdgeStyle::Solid => "solid", EdgeStyle::Dashed => "dashed" },
                "position": kind.position,
            })
        })
        .collect::<Vec<_>>();
    json!({
        "schemaVersion": 1,
        "app": "Ant Studio",
        "database": service.database_path(),
        "dataDir": data_dir,
        "commands": [
            "init", "project", "kind", "edge-kind", "node", "edge", "graph",
            "status", "next", "log", "doctor", "backup", "export", "import",
            "open", "path", "schema"
        ],
        "defaults": { "kinds": node_kinds, "edgeKinds": edge_kinds },
        "examples": [
            "ant init --name \"Example\"",
            "ant node set v1-schema --kind milestone --title \"v1 schema\" --status active",
            "ant node set spike-layout --kind spike --title \"Graph layout\" --status exploring",
            "ant node set decision-layout --kind decision --title \"Layered layout\" --status proposed",
            "ant edge add spike-layout decision-layout --kind informs --note \"settles the layer pass\"",
            "ant edge add v1-schema decision-layout --kind depends-on",
            "ant node status decision-layout accepted",
            "ant next --json"
        ]
    })
}

fn open_app() -> Result<Value, AppError> {
    #[cfg(target_os = "macos")]
    {
        let status = std::process::Command::new("open")
            .args(["-a", "Ant Studio"])
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .status()
            .map_err(AppError::internal)?;
        if status.success() {
            return Ok(json!({ "opened": true, "app": "Ant Studio" }));
        }
        let bundle_candidates = [
            Path::new("target/universal-apple-darwin/release/bundle/macos/Ant Studio.app"),
            Path::new("target/release/bundle/macos/Ant Studio.app"),
        ];
        if let Some(bundle) = bundle_candidates
            .into_iter()
            .find(|candidate| candidate.exists())
        {
            return Err(AppError {
                code: ErrorCode::NotFound,
                message: format!(
                    "Ant Studio is not installed in Applications; bundle found at {} (install with `bun run bundle -- --install` or run `bun run dev`)",
                    bundle.display()
                ),
                details: None,
                retryable: false,
            });
        }
        Err(AppError {
            code: ErrorCode::NotFound,
            message:
                "Ant Studio is not installed in Applications; run `bun run bundle` or `bun run dev`"
                    .to_string(),
            details: None,
            retryable: false,
        })
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(binary) = find_linux_desktop_binary() {
            std::process::Command::new(&binary)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .spawn()
                .map_err(AppError::internal)?;
            return Ok(json!({
                "opened": true,
                "app": "Ant Studio",
                "binary": binary.display().to_string(),
            }));
        }
        let bundle_candidates = [
            Path::new("target/release/bundle/appimage"),
            Path::new("target/release/bundle/deb"),
        ];
        if let Some(bundle) = bundle_candidates
            .into_iter()
            .find(|candidate| candidate.exists())
        {
            return Err(AppError {
                code: ErrorCode::NotFound,
                message: format!(
                    "Ant Studio is not installed; bundle found at {} (install it or run `bun run dev`)",
                    bundle.display()
                ),
                details: None,
                retryable: false,
            });
        }
        Err(AppError {
            code: ErrorCode::NotFound,
            message:
                "Ant Studio (`ant-center`) is not installed on PATH; install a bundle (`bun run bundle`) or run `bun run dev`"
                    .to_string(),
            details: None,
            retryable: false,
        })
    }
    #[cfg(not(any(target_os = "macos", target_os = "linux")))]
    {
        Err(AppError {
            code: ErrorCode::NotFound,
            message:
                "Ant Studio desktop launcher is only bundled for macOS and Linux; run `bun run dev`"
                    .to_string(),
            details: None,
            retryable: false,
        })
    }
}

#[cfg(target_os = "linux")]
fn find_linux_desktop_binary() -> Option<std::path::PathBuf> {
    use std::os::unix::fs::PermissionsExt;

    let is_exec = |path: &Path| -> bool {
        path.is_file()
            && fs::metadata(path)
                .map(|meta| meta.permissions().mode() & 0o111 != 0)
                .unwrap_or(false)
    };

    if let Ok(exe) = std::env::current_exe()
        && let Some(dir) = exe.parent()
    {
        let sibling = dir.join("ant-center");
        if is_exec(&sibling) {
            return Some(sibling);
        }
    }

    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join("ant-center");
            if is_exec(&candidate) {
                return Some(candidate);
            }
        }
    }

    let home_bin = std::env::var_os("HOME")
        .filter(|value| !value.is_empty())
        .map(|home| std::path::PathBuf::from(home).join(".local/bin/ant-center"));
    let fallbacks = [
        home_bin,
        Some(std::path::PathBuf::from("/usr/local/bin/ant-center")),
        Some(std::path::PathBuf::from("/usr/bin/ant-center")),
    ];
    fallbacks.into_iter().flatten().find(|path| is_exec(path))
}

fn resolve(service: &Service, explicit: &Option<String>) -> Result<String, AppError> {
    let cwd = std::env::current_dir().map_err(AppError::internal)?;
    service
        .resolve_project(explicit.as_deref(), &cwd)
        .map(|project| project.slug)
}

impl NodeWrite {
    fn patch(self) -> Result<NodePatch, AppError> {
        let body = match (self.body, self.body_file) {
            (Some(_), Some(_)) => {
                return Err(AppError {
                    code: ErrorCode::Validation,
                    message: "--body and --body-file cannot be combined".to_string(),
                    details: None,
                    retryable: false,
                });
            }
            (Some(body), None) => Some(body),
            (None, Some(path)) => Some(read_body(&path)?),
            (None, None) => None,
        };
        Ok(NodePatch {
            kind: self.kind,
            title: self.title,
            body,
            status: self.status,
            x: self.x,
            y: self.y,
        })
    }
}

fn read_body(path: &Path) -> Result<String, AppError> {
    if path == Path::new("-") {
        let mut body = String::new();
        std::io::stdin()
            .read_to_string(&mut body)
            .map_err(AppError::internal)?;
        return Ok(body);
    }
    fs::read_to_string(path).map_err(AppError::internal)
}

fn parse_statuses(values: &[String], required: bool) -> Result<Vec<Status>, AppError> {
    if values.is_empty() && required {
        return Err(validation("at least one --status id:tone is required"));
    }
    values
        .iter()
        .map(|value| {
            let (id, tone) = value
                .split_once(':')
                .ok_or_else(|| validation("a status looks like id:tone"))?;
            let tone = match tone {
                "neutral" => Tone::Neutral,
                "active" => Tone::Active,
                "warning" => Tone::Warning,
                "danger" => Tone::Danger,
                "done" => Tone::Done,
                other => {
                    return Err(validation(format!(
                        "tone {other:?} must be neutral, active, warning, danger or done"
                    )));
                }
            };
            Ok(Status {
                id: id.to_string(),
                label: title_from_slug(id),
                tone,
            })
        })
        .collect()
}

fn status_from_dto(status: &StatusDto) -> Result<Status, AppError> {
    let tone = match status.tone.as_str() {
        "neutral" => Tone::Neutral,
        "active" => Tone::Active,
        "warning" => Tone::Warning,
        "danger" => Tone::Danger,
        "done" => Tone::Done,
        other => return Err(validation(format!("unknown tone {other:?}"))),
    };
    Ok(Status {
        id: status.id.clone(),
        label: status.label.clone(),
        tone,
    })
}

fn status_json(status: &Status) -> Value {
    json!({
        "id": status.id,
        "label": status.label,
        "tone": match status.tone { Tone::Neutral => "neutral", Tone::Active => "active", Tone::Warning => "warning", Tone::Danger => "danger", Tone::Done => "done" },
    })
}

fn title_from_slug(slug: &str) -> String {
    slug.split('-')
        .filter(|part| !part.is_empty())
        .map(|part| {
            let mut chars = part.chars();
            chars
                .next()
                .map(|first| first.to_ascii_uppercase().to_string() + chars.as_str())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn print_human(value: &Value) {
    match value {
        Value::String(value) => println!("{value}"),
        Value::Number(value) => println!("{value}"),
        Value::Bool(value) => println!("{value}"),
        Value::Null => println!(),
        Value::Array(values) => {
            if values.is_empty() {
                println!("(none)");
            }
            for value in values {
                println!("{}", compact(value));
            }
        }
        Value::Object(_) => println!(
            "{}",
            serde_json::to_string_pretty(value).unwrap_or_default()
        ),
    }
}

fn compact(value: &Value) -> String {
    match value {
        Value::Object(map) => map
            .iter()
            .map(|(key, value)| format!("{key}={}", compact(value)))
            .collect::<Vec<_>>()
            .join("  "),
        Value::Array(values) => values.iter().map(compact).collect::<Vec<_>>().join(", "),
        Value::String(value) => value.clone(),
        other => other.to_string(),
    }
}

fn validation(message: impl Into<String>) -> AppError {
    AppError {
        code: ErrorCode::Validation,
        message: message.into(),
        details: None,
        retryable: false,
    }
}

fn conflict(message: impl Into<String>) -> AppError {
    AppError {
        code: ErrorCode::Conflict,
        message: message.into(),
        details: None,
        retryable: false,
    }
}

fn not_found(message: impl Into<String>) -> AppError {
    AppError {
        code: ErrorCode::NotFound,
        message: message.into(),
        details: None,
        retryable: false,
    }
}

fn code_name(code: ErrorCode) -> &'static str {
    match code {
        ErrorCode::Validation => "validation",
        ErrorCode::NotFound => "notFound",
        ErrorCode::Conflict => "conflict",
        ErrorCode::InvalidState => "invalidState",
        ErrorCode::Io => "io",
        ErrorCode::Cancelled => "cancelled",
        ErrorCode::Internal => "internal",
    }
}

fn exit_code(code: ErrorCode) -> u8 {
    match code {
        ErrorCode::Validation | ErrorCode::Conflict => 4,
        ErrorCode::NotFound => 3,
        ErrorCode::Io => 5,
        ErrorCode::InvalidState | ErrorCode::Internal | ErrorCode::Cancelled => 1,
    }
}
