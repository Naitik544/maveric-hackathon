import ast
import asyncio
import inspect
import os
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def _install_optional_shims():
    """Install lightweight shims ONLY when optional third-party packages are absent locally."""
    if "dotenv" not in sys.modules:
        dotenv_mod = types.ModuleType("dotenv")
        dotenv_mod.load_dotenv = lambda *args, **kwargs: None
        sys.modules["dotenv"] = dotenv_mod

    if "httpx" not in sys.modules:
        httpx_mod = types.ModuleType("httpx")

        class _DummyAsyncClient:
            def __init__(self, *args, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, exc_type, exc, tb):
                return False

            async def post(self, *args, **kwargs):
                raise RuntimeError("Mock httpx.AsyncClient.post in test")

        httpx_mod.AsyncClient = _DummyAsyncClient
        sys.modules["httpx"] = httpx_mod

    if "pydantic" not in sys.modules:
        pydantic_mod = types.ModuleType("pydantic")

        class _FieldInfo:
            def __init__(self, default=..., **kwargs):
                self.default = default
                self.metadata = kwargs

        def Field(default=..., **kwargs):
            return _FieldInfo(default=default, **kwargs)

        class BaseModel:
            def __init__(self, **kwargs):
                annotations = getattr(self.__class__, "__annotations__", {})
                for key in annotations:
                    attr = getattr(self.__class__, key, None)
                    if key in kwargs:
                        val = kwargs[key]
                    elif isinstance(attr, _FieldInfo):
                        if attr.default is ...:
                            raise ValueError(f"Missing required field: {key}")
                        val = attr.default
                    else:
                        val = attr
                    if isinstance(attr, _FieldInfo) and isinstance(val, str):
                        min_len = attr.metadata.get("min_length")
                        max_len = attr.metadata.get("max_length")
                        if min_len is not None and len(val) < min_len:
                            raise ValueError(f"{key} shorter than min_length={min_len}")
                        if max_len is not None and len(val) > max_len:
                            raise ValueError(f"{key} exceeds max_length={max_len}")
                    setattr(self, key, val)

        pydantic_mod.BaseModel = BaseModel
        pydantic_mod.Field = Field
        sys.modules["pydantic"] = pydantic_mod

    if "fastapi" not in sys.modules:
        fastapi_mod = types.ModuleType("fastapi")
        cors_mod = types.ModuleType("fastapi.middleware.cors")

        class HTTPException(Exception):
            def __init__(self, status_code: int, detail: str):
                super().__init__(detail)
                self.status_code = status_code
                self.detail = detail

        class _Status:
            HTTP_400_BAD_REQUEST = 400
            HTTP_401_UNAUTHORIZED = 401
            HTTP_503_SERVICE_UNAVAILABLE = 503

        class FastAPI:
            def __init__(self, *args, **kwargs):
                self.middlewares = []

            def add_middleware(self, *args, **kwargs):
                self.middlewares.append((args, kwargs))

            def middleware(self, *args, **kwargs):
                return lambda fn: fn

            def get(self, *args, **kwargs):
                return lambda fn: fn

            def post(self, *args, **kwargs):
                return lambda fn: fn

        fastapi_mod.FastAPI = FastAPI
        fastapi_mod.HTTPException = HTTPException
        fastapi_mod.Header = lambda default=None: default
        fastapi_mod.Request = object
        fastapi_mod.status = _Status()
        cors_mod.CORSMiddleware = object
        sys.modules["fastapi"] = fastapi_mod
        sys.modules["fastapi.middleware"] = types.ModuleType("fastapi.middleware")
        sys.modules["fastapi.middleware.cors"] = cors_mod


_install_optional_shims()

import models  # noqa: E402
import main as backend_main  # noqa: E402
from services import gemini_service  # noqa: E402


class TestSafeBankBackend(unittest.TestCase):
    def test_pydantic_bounds(self):
        req = models.SMSRequest(message="Verify KYC now")
        self.assertEqual(req.message, "Verify KYC now")

        with self.assertRaises(Exception):
            models.SMSRequest(message="")

        with self.assertRaises(Exception):
            models.SMSRequest(message="x" * 5001)

        with self.assertRaises(Exception):
            models.CallRequest(transcript="a" * 5001)

        report = models.ReportScamRequest(
            scam_type="SMS Phishing",
            scammer_contact="fake@ybl",
            description="Asked for 6-digit OTP.",
        )
        self.assertEqual(report.scam_type, "SMS Phishing")

    def test_fallback_rule_based_analyzer(self):
        high = gemini_service.fallback_rule_based_analyzer(
            "Dear Customer, Your SBI account is blocked today. Share OTP at http://sbi-kyc-update.com immediately.",
            "SMS Message",
        )
        self.assertGreaterEqual(high.riskScore, 75)
        self.assertEqual(high.riskLevel, "High Risk")

        safe = gemini_service.fallback_rule_based_analyzer(
            "Your courier package was delivered to your front desk.",
            "SMS Message",
        )
        self.assertLess(safe.riskScore, 25)
        self.assertEqual(safe.riskLevel, "Safe")

    def test_gemini_uses_header_not_query_param_and_is_async(self):
        self.assertTrue(inspect.iscoroutinefunction(gemini_service.analyze_with_gemini))
        self.assertTrue(inspect.iscoroutinefunction(gemini_service._call_gemini_http))

        src = (BACKEND_DIR / "services" / "gemini_service.py").read_text(encoding="utf-8")
        self.assertNotIn("?key=", src)
        self.assertNotIn("requests.post", src)
        self.assertIn("x-goog-api-key", src)
        self.assertIn("httpx.AsyncClient", src)

        fake_response = types.SimpleNamespace(
            raise_for_status=lambda: None,
            json=lambda: {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": '{"riskScore":95,"riskLevel":"High Risk","scamCategory":"Phishing","confidence":99.0,"reasons":["Fake link"],"safetyAdvice":["Do not click"],"summary":"Phishing"}'
                                }
                            ]
                        }
                    }
                ]
            },
        )
        mock_client = AsyncMock()
        mock_client.__aenter__.return_value = mock_client
        mock_client.__aexit__.return_value = False
        mock_client.post = AsyncMock(return_value=fake_response)

        with patch.object(gemini_service.httpx, "AsyncClient", return_value=mock_client):
            raw = asyncio.run(gemini_service._call_gemini_http("test prompt", "secret-key"))
            self.assertIn('"riskScore":95', raw)
            called_url = mock_client.post.call_args.args[0]
            called_headers = mock_client.post.call_args.kwargs["headers"]
            self.assertNotIn("secret-key", called_url)
            self.assertEqual(called_headers["x-goog-api-key"], "secret-key")

    def test_cors_and_internal_token_security(self):
        with patch.dict(os.environ, {"ALLOWED_ORIGINS": "*, https://app.example.com "}):
            origins = backend_main.parse_allowed_origins()
            self.assertEqual(origins, ["https://app.example.com"])

        with patch.dict(
            os.environ,
            {"INTERNAL_SERVICE_TOKEN": "super-secret-token", "APP_ENV": "production"},
        ):
            with self.assertRaises(backend_main.HTTPException):
                backend_main.verify_internal_service_token(None)
            with self.assertRaises(backend_main.HTTPException):
                backend_main.verify_internal_service_token("wrong")
            backend_main.verify_internal_service_token("super-secret-token")

        # Verify backend Python modules parse cleanly via AST
        for rel in ("main.py", "models.py", "services/gemini_service.py"):
            ast.parse((BACKEND_DIR / rel).read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
