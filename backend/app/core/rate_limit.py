import time
from collections import defaultdict, deque
from fastapi import Request
from starlette.middleware.base import BaseHTTPMiddleware
from fastapi.responses import JSONResponse

class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, limit: int = 30, window_seconds: int = 60):
        super().__init__(app)
        self.limit, self.window = limit, window_seconds
        self.hits = defaultdict(deque)
    async def dispatch(self, request: Request, call_next):
        sensitive = request.url.path.startswith(("/api/v1/auth/login", "/api/v1/auth/register", "/api/v1/auth/forgot", "/api/v1/auth/reset"))
        if sensitive:
            key = (request.client.host if request.client else "unknown", request.url.path)
            now = time.monotonic()
            q = self.hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                return JSONResponse(status_code=429, content={"detail": "Too many requests. Try again later."})
            q.append(now)
        return await call_next(request)
