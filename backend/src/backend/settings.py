from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    frontend_origin: str = "http://localhost:3000"
    upload_limit_bytes: int = 10 * 1024 * 1024
    database_url: str = "sqlite:///./whatsapp_order_book.db"
    upload_dir: str = "./data/private_uploads"
    openrouter_api_key: str = ""
    openrouter_model: str = "openrouter/free"
    groq_api_key: str = ""
    groq_model: str = "openai/gpt-oss-20b"
    auth_secret_key: str = "local-development-only-change-before-deployment"
    environment: str = "development"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
