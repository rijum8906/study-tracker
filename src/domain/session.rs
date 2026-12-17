use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::domain::SessionError;

#[derive(Debug, Serialize, Deserialize)]
pub struct Session {
    pub id: i64,
    pub subject: String,
    pub topic: Option<String>,
    pub started_at: Option<DateTime<Utc>>,
    pub ended_at: Option<DateTime<Utc>>,
    pub duration: u64,
    pub is_running: bool,
}

impl Session {
    pub fn new(id: i64, subject: String, topic: Option<String>) -> Self {
        Self {
            id,
            subject,
            topic,
            started_at: None,
            ended_at: None,
            duration: 0,
            is_running: false,
        }
    }

    pub fn toggle_resume(&mut self) -> Result<(), SessionError> {
        if let Some(end_time) = self.ended_at
            && end_time < Utc::now()
        {
            return Err(SessionError::Wrong("Session has already ended".to_string()));
        }
        self.is_running = !self.is_running;

        Ok(())
    }

    pub fn start(&mut self) -> Result<(), SessionError> {
        if let Some(end_time) = self.started_at
            && end_time > Utc::now()
        {
            self.started_at = Some(Utc::now());
        }

        Ok(())
    }

    pub fn end(&mut self) -> Result<(), SessionError> {
        if let Some(end_time) = self.ended_at
            && end_time > Utc::now()
        {
            self.ended_at = Some(Utc::now());
        }

        Ok(())
    }
}
