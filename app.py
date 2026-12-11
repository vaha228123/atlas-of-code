import json
from pathlib import Path
from flask import Flask, jsonify, render_template, request

ROOT = Path(__file__).resolve().parent
app = Flask(__name__)
SEARCH_FIELDS = {
    "reference": ["lang", "category", "title", "lead", "note", "code", "output"],
    "tasks": ["lang", "category", "title", "task_title", "task_prompt", "task_code",
              "task_hint", "task_answer"],
}
app.jinja_env.globals["search_fields"] = SEARCH_FIELDS

def articles():
    return json.loads((ROOT / "articles.json").read_text(encoding="utf-8"))

@app.get("/")
def home():
    return render_template("index.html", offline=None)

@app.get("/api/articles")
def catalog():
    view = request.args.get("view", "reference")
    fields = SEARCH_FIELDS.get(view, SEARCH_FIELDS["reference"])
    words = request.args.get("q", "").lower().split()
    lang = request.args.get("lang", "")
    category = request.args.get("category", "")
    matches = []
    for item in articles():
        if lang and item["lang"] != lang or category and item["category"] != category:
            continue
        haystack = " ".join(item[field] for field in fields).lower()
        if all(word in haystack for word in words):
            matches.append(item)
    return jsonify(matches)

@app.get("/api/articles/<slug>")
def article(slug):
    for item in articles():
        if item["id"] == slug:
            return jsonify(item)
    return jsonify(error="Статья не найдена"), 404

if __name__ == "__main__":
    app.run()
