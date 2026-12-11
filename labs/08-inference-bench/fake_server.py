#!/usr/bin/env python3
"""A fake OpenAI-compatible streaming server to try bench_client.py without a GPU.

It imitates an inference engine with continuous batching: a fixed "prefill" delay, then one token
every decode step, and the step gets slower as more requests share the batch.

  python fake_server.py --port 8000 &
  python bench_client.py --model fake --concurrency 1,4,16 --requests 16 --max-tokens 32
"""

import argparse
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

active = 0
lock = threading.Lock()
PREFILL_S, STEP_S, PER_SEQ_S = (
    0.05,
    0.010,
    0.002,
)  # illustrative numbers, not a real GPU


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        global active
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        n = int(body.get("max_tokens", 16))
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        with lock:
            active += 1
        try:
            time.sleep(PREFILL_S)
            for i in range(n):
                with lock:
                    batch = active
                time.sleep(STEP_S + PER_SEQ_S * batch)  # bigger batch -> slower step
                chunk = {"choices": [{"text": f" t{i}", "index": 0}]}
                self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
                self.wfile.flush()
            self.wfile.write(b"data: [DONE]\n\n")
        finally:
            with lock:
                active -= 1


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8000)
    port = ap.parse_args().port
    print(f"fake server on http://localhost:{port}")
    ThreadingHTTPServer.request_queue_size = (
        256  # default backlog of 5 drops bursts of connections
    )
    ThreadingHTTPServer.daemon_threads = True
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
