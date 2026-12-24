import "dotenv/config";
import express from "express";
import OpenAI from "openai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 3000);
const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

app.use(express.json({ limit: "18mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, configured: Boolean(process.env.OPENAI_API_KEY) });
});

app.post("/api/analyze", async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({ error: "Missing OPENAI_API_KEY. Copy .env.example to .env and add your API key." });
    }

    const { image, category = "auto", condition = "unknown", notes = "", currency = "EUR" } = req.body || {};
    if (typeof image !== "string" || !/^data:image\/(jpeg|jpg|png|webp);base64,/.test(image)) {
      return res.status(400).json({ error: "Send a JPEG, PNG or WebP image as a base64 data URL." });
    }
    if (image.length > 16_000_000) {
      return res.status(413).json({ error: "Image is too large. Retake or upload a smaller image." });
    }

    const instructions = `You are an evidence-led luxury and second-hand goods identification assistant.
Analyze the supplied item image(s) and return a useful resale assessment.
Important rules:
- A photo cannot prove authenticity. Never certify an item as authentic or assign a mathematically precise probability.
- Separate visible evidence, plausible inferences, and unknowns. Be explicit when a serial, movement, hallmark, label, material, or provenance cannot be verified from this photo.
- Give an authenticity risk label: "Lower concern", "Needs verification", or "High concern". This is a preliminary visual screen, not an authentication certificate.
- Identify likely brand, item type, model/reference and era only when supported; otherwise say unknown and list what additional close-ups are needed.
- Give a realistic resale range in the requested currency, not an invented exact price. State assumptions about condition, completeness, region and sale channel. If identification is uncertain, make the range broad or say insufficient evidence.
- Distinguish estimated original retail price from current resale value. Do not invent original retail price.
- Do not claim to have checked live listings or completed a market search. This version has no live marketplace feed.
- Include a short list of next photos/tests that would materially improve confidence.
- Output clear Markdown with these exact headings: "Quick identification", "Authenticity screen", "Resale estimate", "What supports this", "What is missing", "Next shots to take".
- Under Resale estimate include low/high range, likely asking price, likely quick-sale price, and assumptions where defensible. Use ${currency}.
- Use the user's condition and notes as context, not as proof.`;

    const prompt = `Category: ${category}
Condition reported by user: ${condition}
User notes: ${String(notes).slice(0, 1500) || "None"}
Currency: ${currency}

Assess the item in the image. Be conservative and say what cannot be determined.`;

    const response = await client.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-6.3-astra",
      instructions,
      input: [{
        role: "user",
        content: [
          { type: "input_text", text: prompt },
          { type: "input_image", image_url: image, detail: "high" }
        ]
      }]
    });

    res.json({ analysis: response.output_text || "No analysis text was returned." });
  } catch (error) {
    console.error("Analysis failed:", error?.message || error);
    const status = error?.status && Number.isInteger(error.status) ? error.status : 500;
    res.status(status).json({ error: "Analysis failed. Check the server log and API configuration." });
  }
});

app.listen(port, () => {
  console.log(`ASTR4 Resale Scanner running at http://localhost:${port}`);
});