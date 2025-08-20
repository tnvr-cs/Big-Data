"""
fetch_article_live.py
- fetch one live article from newsapi every n seconds
- avoid duplicates by title/url
- append to data/new_articles.json (a list of articles)
- print simple logs

run:
  python scripts/fetch_article_live.py

stop:
  ctrl + c

requirements:
  pip install requests python-dotenv
  .env file with: NEWSAPI_KEY=your_key_here
"""

import os, json, time, random
import requests
from dotenv import load_dotenv

# settings
DATA_PATH = "data/new_articles.json"
POLL_SEC  = 30
PAGE_SIZE = 50
LANGUAGE   = "en"
NEWS_URL  = "https://newsapi.org/v2/top-headlines"

# load API key from .env file
load_dotenv()
API_KEY = os.getenv("NEWSAPI_KEY")
if not API_KEY:
  raise SystemExit("NEWSAPI_KEY not found in .env")

def load_list(path: str):
  if not os.path.exists(path):
    return []
  try:
    with open(path, "r", encoding="utf-8") as f:
      data = json.load(f)
  except Exception:
    return []
  if isinstance(data, dict):
    return [data]
  return data if isinstance(data, list) else []

def save_list(path: str, articles):
  os.makedirs(os.path.dirname(path), exist_ok=True)
  with open(path, "w", encoding="utf-8") as f:
    json.dump(articles, f, indent=2, ensure_ascii=False)

def fetch_live_articles():
  params = {
    "language": LANGUAGE,
    "pageSize": PAGE_SIZE,
    "apiKey": API_KEY,
  }
  r = requests.get(NEWS_URL, params=params, timeout=30)
  if r.status_code != 200:
    raise RuntimeError(f"http {r.status_code}: {r.text[:200]}")
  payload = r.json()
  return payload.get("articles", []) or []

# shuffle list so we don't always pick the same article
def pick_new_article(candidates, seen_articles, seen_urls):
  random.shuffle(candidates)
  for a in candidates:
    t = (a.get("title") or "").strip()
    u = (a.get("url") or "").strip()
    if not t:
      continue
    if t not in seen_articles and (not u or u not in seen_urls):
      return a
  return None

def main():
  print("live search running (ctrl+c to stop)")
  articles = load_list(DATA_PATH)
  seen_articles = set((a.get("title") or "").strip() for a in articles if isinstance(a, dict))
  seen_urls   = set((a.get("url") or "").strip()   for a in articles if isinstance(a, dict))

  # make sure the json file exists even if empty
  if not os.path.exists(DATA_PATH):
    save_list(DATA_PATH, articles)

  try:
    while True:
      try:
        batch = fetch_live_articles()
      except Exception as e:
        print("fetch error:", e)
        time.sleep(POLL_SEC)
        continue

      new_article = pick_new_article(batch, seen_articles, seen_urls)

      if not new_article:
        print(f"no new recent articles. total stored: {len(articles)}")
      else:
        new_article["title"] = (new_article.get("title") or "").strip()
        new_article["description"] = (new_article.get("description") or "").strip()
        new_article["url"] = (new_article.get("url") or "").strip()

        articles.append(new_article)
        if new_article["title"]:
          seen_articles.add(new_article["title"])
        if new_article["url"]:
          seen_urls.add(new_article["url"])

        save_list(DATA_PATH, articles)

        print(f"added: {new_article['title'][:80]}")
        print(f"total stored: {len(articles)}")

      time.sleep(POLL_SEC)

  except KeyboardInterrupt:
    print("\nstopped script")

if __name__ == "__main__":
  main()
