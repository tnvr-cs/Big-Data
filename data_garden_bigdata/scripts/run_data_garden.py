# run_data_garden.py
# start a simple static server, the live fetcher, and the sentiment loop
# run:  python scripts/run_data_garden.py
# stop: ctrl + c

import os
import sys
import subprocess
import time

# settings
PROJECT_DIR   = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARTICLES_PATH = os.path.join(PROJECT_DIR, "data", "new_articles.json")
PORT          = 8000

def make_articles_file():
    os.makedirs(os.path.dirname(ARTICLES_PATH), exist_ok=True)
    if not os.path.exists(ARTICLES_PATH) or os.path.getsize(ARTICLES_PATH) == 0:
        with open(ARTICLES_PATH, "w", encoding="utf-8") as f:
            f.write("[]")

def start_http():
    return subprocess.Popen([sys.executable, "-m", "http.server", str(PORT)], cwd=PROJECT_DIR)

def start_fetcher():
    return subprocess.Popen([sys.executable, "scripts/fetch_article_live.py"], cwd=PROJECT_DIR)

def run_sentiment_once():
    subprocess.run([sys.executable, "scripts/articles_sentiment.py"], cwd=PROJECT_DIR)

def main():
    make_articles_file()

    # start server and fetcher
    http_proc  = start_http()
    fetch_proc = start_fetcher()

    print("\n--- running ---")
    print(f"open  http://localhost:{PORT}/web/")
    print("data  data/new_articles.json (auto-updates)")
    print("stop  ctrl + c\n")

    last_sentiment = 0.0
    interval = 15

    try:
        while True:
            # exit if fetcher stops
            ret = fetch_proc.poll()
            if ret is not None:
                print("fetcher exited with code", ret)
                break

            # run sentiment every 15 secs
            now = time.time()
            if now - last_sentiment >= interval:
                try:
                    run_sentiment_once()
                except Exception as e:
                    print("sentiment error:", e)
                last_sentiment = now

            time.sleep(1)
    except KeyboardInterrupt:
        print("\nstopping script")
    finally:
        for p in (fetch_proc, http_proc):
            try:
                p.terminate()
            except Exception:
                pass

if __name__ == "__main__":
    main()
