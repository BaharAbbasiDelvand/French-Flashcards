from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    gemini_api_key: str = ""
    model_quality: str = "gemini-3.5-flash-lite"
    model_bulk: str = "gemini-3.5-flash-lite"
    cors_origins: str = "http://localhost:5173"
    auth0_domain: str = ""
    auth0_audience: str = ""
    auth0_client_id: str = ""
    supabase_url: str = ""
    supabase_service_key: str = ""


settings = Settings()

