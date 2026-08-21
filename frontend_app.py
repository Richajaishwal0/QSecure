from flask import Flask, render_template


app = Flask(__name__)


@app.route("/")
def home():
    return render_template("index.html", api_base_url="http://127.0.0.1:5000")


if __name__ == "__main__":
    app.run(port=5500, debug=True)
