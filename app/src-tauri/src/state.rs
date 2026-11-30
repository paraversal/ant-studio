use std::sync::Arc;

use ant_center_platform::SystemClock;
use ant_center_service::Service;
use kit_ipc::AppError;

pub struct AppState {
    service: Result<Service, AppError>,
}

impl AppState {
    pub fn open() -> Self {
        let service = ant_center_platform::data_dir()
            .map_err(AppError::internal)
            .and_then(|dir| {
                let service = Service::open(&dir, Arc::new(SystemClock))?;
                let _ = service.ensure_daily_backup();
                Ok(service)
            });
        Self { service }
    }

    pub fn service(&self) -> Result<&Service, AppError> {
        self.service.as_ref().map_err(Clone::clone)
    }
}
