import os
import json
from nltk.sentiment import SentimentIntensityAnalyzer

in_path = "data/new_articles.json"
if not os.path.exists(in_path):
    raise SystemExit("missing data/new_articles.json")

# load articles
with open(in_path, "r", encoding="utf-8") as f:
    data = json.load(f)
if not isinstance(data, list):
    raise SystemExit("expected a list in new_articles.json")

# setup sentiment
try:
    sia = SentimentIntensityAnalyzer()
except Exception as e:
    raise SystemExit(f"could not init sentiment analyzer: {e}")

# map sentiment/life_length to a range between 0 and 10
def life_length(text):
    if not text:
        return 5
    compound = sia.polarity_scores(text).get("compound", 0.0)
    score_01 = (compound + 1.0) / 2.0
    life = int(round(score_01 * 10))
    return max(0, min(10, life))

# animation settings
FRAMES = 8
BASE_MS = 8000
STEP_MS = 2000

def total_cycle(life_len):
    return int(BASE_MS + STEP_MS * life_len)

# update each article
changed = 0
for a in data:
    title = (a.get("title") or "").strip()
    desc  = (a.get("description") or "").strip()
    text = f"{title}. {desc}".strip().strip(".")

    life = life_length(text)
    a["life_length"] = life

    total_ms = total_cycle(life)
    frame_ms = total_ms / FRAMES

    a["animation"] = {
        "frames": FRAMES,
        "total_ms": int(round(total_ms)),
        "frame_ms": int(round(frame_ms)),
    }
    changed += 1

# save back to json
with open(in_path, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print(f"tagged {changed} articles with sentiment")
