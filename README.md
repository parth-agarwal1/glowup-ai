# 🌟 GlowUp AI — AI-Powered Personalized Beauty Advisor

> Built for the Perfect Corp x Pegasus Hackathon

GlowUp AI analyzes your skin using Perfect Corp's AI Skin Analysis API — detecting 14+ concerns including wrinkles, acne, pores, dark circles, and more — then generates a personalized skincare routine tailored to your unique needs.

## ✨ Features

- **AI Skin Analysis** — Upload a selfie to get scores for 14 skin health metrics
- **GlowUp Score** — Gamified overall skin health rating (0-100)
- **Personalized Routines** — Morning & evening skincare routines based on your results
- **Smart Ingredients** — Key ingredient recommendations mapped to your top concerns
- **Beautiful UI** — Dark-mode glassmorphism design with animated score visualizations

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Create .env with your API key
echo "PERFECTCORP_API_KEY=your_api_key_here" > .env

# 3. Start the server
npm start
```

Open **http://localhost:3000** in your browser.

## 🔌 API Integration

This project integrates the **Perfect Corp AI Skin Analysis API (v2.0)** with:

| Step | Endpoint | Purpose |
|------|----------|---------|
| 1 | `POST /s2s/v2.0/file/skin-analysis` | Create file entry & get upload URL |
| 2 | `PUT <presigned_url>` | Upload image binary to S3 |
| 3 | `POST /s2s/v2.0/task/skin-analysis` | Start analysis with 14 HD actions |
| 4 | `GET /s2s/v2.0/task/skin-analysis/{id}` | Poll until results are ready |

All API calls are proxied through the Express backend — the API key never touches the client.

## 🏗️ Architecture

```
Browser → Express Server → Perfect Corp API
  ↑           ↓
  └── Results + Recommendations (client-side engine)
```

## 📁 Project Structure

```
glowup-ai/
├── server.js          # Express backend (API proxy)
├── public/
│   ├── index.html     # Single-page app
│   ├── css/styles.css # Design system
│   └── js/app.js      # Frontend logic + recommendations engine
├── .env               # API key (gitignored)
└── package.json
```

## 🛡️ Tech Stack

- **Frontend**: Vanilla JS, CSS (glassmorphism, animations)
- **Backend**: Node.js + Express
- **API**: Perfect Corp AI Skin Analysis v2.0
- **Fonts**: Inter, Outfit (Google Fonts)

## 📄 License

Built for hackathon purposes. Uses Perfect Corp APIs under their Terms of Service.
