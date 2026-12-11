import type { SellerPreset } from "@/domain/profile";
import { intel, opp, person, signal, unit } from "../dsl";

/**
 * Baseten territory: software companies putting their own and open models in
 * front of users, where latency, reliability and GPU cost are product
 * problems. Target companies are real; theses are seller inference; people,
 * stages and dollars are demo. Nothing here describes an actual customer
 * relationship.
 */
export const baseten: SellerPreset = {
  aliases: ["baseten", "baseten inc", "base ten"],
  profile: {
    id: "baseten",
    company: "Baseten",
    productName: "Baseten",
    product: "Inference platform: serve open, fine-tuned and custom models in production with low latency and high reliability",
    category: "AI inference infrastructure",
    role: "AE",
    territoryLabel: "Baseten Strategic",
    motion: "production inference",
    icp: "Software companies with AI features in production that have outgrown a single model API and need faster, cheaper and more reliable inference for open or custom models.",
    valueProps: [
      "Low-latency serving tuned per model",
      "Autoscaling across regions and clouds for uneven traffic",
      "Dedicated, self-hosted and hybrid deployment options",
      "Engineers who help optimize models for production",
    ],
    personas: ["VP / Head of AI Engineering", "Director, ML Platform", "Head of Infrastructure", "CTO", "Staff ML Engineer"],
    archetype: "ai-platform",
    source: "preset",
  },
  seeds: [
    {
      id: "shopify",
      name: "Shopify",
      sector: "Commerce platform",
      tier: 1,
      potentialArr: 6_000_000,
      motion: "production inference for merchant AI",
      lastActivityDaysAgo: 2,
      lastActivity: "Latency benchmark review with the ML Platform team",
      thesis:
        "Merchant-facing AI has to answer quickly during the busiest shopping hours of the year. Serving fine-tuned models under peak load is the opening; a shared inference layer is the expansion. Seller hypothesis, not a confirmed opportunity. Finance Systems is held dormant.",
      units: [
        unit("ml", "ML Platform", "data-ai", "Training, serving and evaluation for product teams. The live benchmark sits here.", { size: 1.4 }),
        unit("merchant", "Merchant AI Products", "product-engineering", "Assistant, content and storefront features.", { short: "Merchant AI" }),
        unit("search", "Search & Discovery", "product-engineering", "Product search, ranking and embeddings.", { short: "Search" }),
        unit("finance", "Finance Systems", "finance", "Back-office systems. No AI workload in scope for this demo.", { dormant: true, short: "Finance" }),
      ],
      stakeholders: [
        person("dir-ml", "Director, ML Platform", "Technical Buyer", 4, "ml", "meeting", "Meeting booked to agree benchmark targets."),
        person("staff", "Staff ML Engineer, Inference", "Champion", 4, "ml", "engaged", "Champion: tired of hand-tuning GPU autoscaling."),
        person("vp", "VP, Engineering", "Executive Sponsor", 5, "ml", "unworked", "Sponsor for shared infrastructure. Unworked."),
        person("sec", "Head of Infrastructure Security", "Security", 3, "ml", "engaged", "Wants merchant data kept inside approved regions."),
        person("pm", "Director, Merchant AI", "Technical Buyer", 4, "merchant", "researched", "Judges every feature on time to first token."),
        person("search-lead", "Engineering Lead, Search Relevance", "Influencer", 4, "search", "unworked", "Embedding jobs compete with live traffic for GPUs."),
      ],
      opportunities: [
        opp("serving", "Peak-season serving for fine-tuned models", "ml", 1_800_000, "Qualified", ["dir-ml", "staff"], "Run the latency benchmark on one fine-tuned model at peak load.", "staff"),
        opp("shared", "Shared inference layer for merchant AI", "merchant", 3_600_000, "Forming", ["vp", "sec", "pm", "search-lead"], "Working session on one serving layer across product teams.", "sec"),
      ],
      signals: [
        signal("Peak-season readiness", "Demo: load testing for the holiday peak has started.", "earnings-priority", "strong", "ml"),
        signal("New assistant features", "Demo: more merchant tasks are moving to the assistant.", "product-launch", "moderate", "merchant"),
      ],
      intelligence: [
        intel("Business Model", "Commerce for businesses of every size", "Shopify provides online storefronts, checkout and back-office tools to merchants around the world."),
        intel("AI Adoption", "AI for merchants", "Shopify has launched AI features for merchants, including an assistant. Seller inference: latency and cost per request now shape the product."),
        intel("Digital Surface", "Extreme seasonal peaks", "Traffic concentrates around holiday shopping. Seller inference: autoscaling under load is the proof that matters."),
      ],
    },
    {
      id: "notion",
      name: "Notion",
      sector: "Productivity software",
      tier: 1,
      potentialArr: 4_200_000,
      motion: "low-latency AI features",
      lastActivityDaysAgo: 5,
      lastActivity: "Cost-per-request review with AI Engineering",
      thesis:
        "When AI sits inside the document, people notice every pause. Moving selected features to tuned open models could cut both wait and cost. Seller hypothesis.",
      units: [
        unit("ai", "AI Engineering", "data-ai", "Assistant, search and writing features.", { size: 1.3, short: "AI Eng" }),
        unit("infra", "Infrastructure", "infrastructure", "Core services and reliability.", { short: "Infra" }),
        unit("growth", "Growth Engineering", "product-engineering", "Activation and packaging of AI features.", { short: "Growth" }),
      ],
      stakeholders: [
        person("head-ai", "Head of AI Engineering", "Technical Buyer", 4, "ai", "engaged", "Compares models feature by feature."),
        person("ml-eng", "Senior ML Engineer", "Champion", 4, "ai", "engaged", "Wants to ship a fine-tuned reranker without owning GPUs."),
        person("sre", "Director, Reliability", "Influencer", 4, "infra", "contacted", "Asks what happens when a provider has an incident."),
        person("cto", "Chief Technology Officer", "Economic Buyer", 5, "infra", "unworked", "Signs off on new infrastructure vendors."),
      ],
      opportunities: [
        opp("rerank", "Custom retrieval models for workspace search", "ai", 1_300_000, "Discovery", ["head-ai", "ml-eng", "sre"], "Pick one retrieval model and agree a latency target.", "ml-eng"),
      ],
      signals: [signal("AI cost review", "Demo: cost per AI request is now a tracked product metric.", "vendor-evaluation", "moderate", "ai")],
      intelligence: [
        intel("Digital Surface", "Documents, wikis and projects", "Notion combines notes, documents, databases and project tools in one workspace."),
        intel("AI Adoption", "AI inside the workspace", "Notion sells AI features for writing, search and agents. Seller inference: several model providers are used side by side."),
      ],
    },
    {
      id: "twilio",
      name: "Twilio",
      sector: "Communications software",
      tier: 1,
      potentialArr: 3_800_000,
      motion: "real-time voice inference",
      lastActivityDaysAgo: 11,
      lastActivity: "Voice latency targets shared by Conversational AI",
      thesis:
        "A voice agent that pauses feels broken. Speech models need to run close to the call with steady tail latency. Real-time voice is the opening. Seller hypothesis.",
      units: [
        unit("voice", "Conversational AI", "data-ai", "Speech and agent capabilities for developers.", { size: 1.2, short: "Voice AI" }),
        unit("platform", "Platform Engineering", "infrastructure", "Global communications infrastructure.", { short: "Platform" }),
        unit("data", "Customer Data", "data-ai", "Profile data; no inference workload in this demo.", { dormant: true, short: "Data" }),
      ],
      stakeholders: [
        person("dir-voice", "Director, Conversational AI", "Technical Buyer", 4, "voice", "engaged", "Needs steady tail latency, not a good average."),
        person("principal", "Principal Engineer, Speech", "Champion", 3, "voice", "contacted", "Has open speech models working in a lab."),
        person("infra-dir", "Director, Global Infrastructure", "Influencer", 4, "platform", "researched", "Cares where each region's traffic runs."),
        person("svp", "SVP, Engineering", "Economic Buyer", 5, "platform", "unworked", "Budget owner for platform investments."),
      ],
      opportunities: [
        opp("speech", "Regional serving for speech models", "voice", 1_100_000, "Discovery", ["dir-voice", "principal"], "Test one speech model in two regions against the target.", "principal"),
      ],
      signals: [signal("Voice agent roadmap", "Demo: voice agents are a named roadmap theme.", "product-launch", "moderate", "voice")],
      intelligence: [
        intel("Business Model", "Communications APIs", "Twilio sells messaging, voice, email and customer-data products to developers and businesses."),
        intel("Engineering Complexity", "Real-time audio", "Seller inference: voice leaves only a few hundred milliseconds for the whole round trip, so serving location matters."),
      ],
    },
    {
      id: "zoom",
      name: "Zoom",
      sector: "Collaboration software",
      tier: 2,
      potentialArr: 3_200_000,
      motion: "cost-efficient meeting AI",
      lastActivityDaysAgo: 25,
      lastActivity: "Follow-up sent to the AI Infrastructure lead",
      thesis:
        "Summaries and transcripts run on a very large number of meetings, so small savings per meeting add up. Cost-efficient meeting AI is the opening. Seller hypothesis.",
      units: [
        unit("ai", "AI Infrastructure", "infrastructure", "Serving for meeting and phone AI.", { size: 1.2, short: "AI Infra" }),
        unit("product", "Meetings Product", "product-engineering", "Summaries, transcripts and follow-ups.", { short: "Meetings" }),
      ],
      stakeholders: [
        person("lead", "Head of AI Infrastructure", "Technical Buyer", 4, "ai", "engaged", "Tracks GPU utilization every week."),
        person("eng", "Staff Engineer, Model Serving", "Champion", 3, "ai", "contacted", "Maintains an in-house serving stack."),
        person("cto", "Chief Technology Officer", "Economic Buyer", 5, "ai", "unworked", "Decides build versus buy."),
      ],
      opportunities: [
        opp("summaries", "Batch and live serving for summaries", "ai", 900_000, "Discovery", ["lead", "eng"], "Revive the thread with a utilization comparison.", "eng"),
      ],
      signals: [signal("GPU utilization target", "Demo: infrastructure set a utilization goal for the year.", "earnings-priority", "moderate", "ai")],
      intelligence: [
        intel("Digital Surface", "Meetings, phone and chat", "Zoom offers meetings, phone, team chat and contact-center products."),
        intel("AI Adoption", "AI companion features", "Zoom includes AI summaries and assistance across its products. Seller inference: including AI in paid plans makes cost per use a margin question."),
      ],
    },
    {
      id: "figma",
      name: "Figma",
      sector: "Design software",
      tier: 2,
      potentialArr: 3_000_000,
      motion: "generative design features",
      lastActivityDaysAgo: 8,
      lastActivity: "Image-model serving session with AI Platform",
      thesis:
        "Generating an image or layout inside a live canvas is only useful if it arrives while the idea is fresh. Image and multimodal serving is the opening. Seller hypothesis.",
      units: [
        unit("ai", "AI Platform", "data-ai", "Models behind generation and search features.", { size: 1.2 }),
        unit("product", "Product Engineering", "product-engineering", "Canvas, prototyping and developer tools.", { short: "Product" }),
      ],
      stakeholders: [
        person("mgr", "Engineering Manager, AI Platform", "Technical Buyer", 4, "ai", "engaged", "Runs more model variants each quarter."),
        person("research", "Applied Research Lead", "Champion", 4, "ai", "engaged", "Champion: wants new checkpoints live the same day."),
        person("pm", "Group Product Manager, Generative Features", "Influencer", 3, "product", "contacted", "Watches drop-off while people wait."),
        person("vp", "VP, Engineering", "Economic Buyer", 5, "product", "unworked", "Owns the platform budget."),
      ],
      opportunities: [
        opp("image", "Image-model serving on the canvas", "ai", 1_000_000, "Qualified", ["mgr", "research", "pm"], "Deploy one image model and measure time to first result.", "research"),
      ],
      signals: [signal("Generative feature launches", "Demo: new generative features are on the release calendar.", "product-launch", "strong", "product")],
      intelligence: [
        intel("Digital Surface", "Design to development", "Figma is a browser-based design platform used by designers, developers and product teams."),
        intel("AI Adoption", "Generation in the product", "Figma has launched AI features that create designs and prototypes. Seller inference: image and multimodal models need different tuning from text."),
      ],
    },
    {
      id: "netflix",
      name: "Netflix",
      sector: "Streaming",
      tier: 2,
      potentialArr: 2_800_000,
      motion: "burst capacity for media models",
      lastActivityDaysAgo: 33,
      lastActivity: "Discovery meeting with Media ML Infrastructure",
      thesis:
        "A strong internal platform means Netflix buys only what saves real engineering time. Burst capacity for media models such as dubbing and artwork is a narrow opening. Seller hypothesis.",
      units: [
        unit("media", "Media ML Infrastructure", "data-ai", "Models for localization, artwork and video.", { size: 1.2, short: "Media ML" }),
        unit("platform", "Cloud Platform", "infrastructure", "Compute and reliability tooling.", { short: "Cloud" }),
      ],
      stakeholders: [
        person("lead", "Manager, Media ML Infrastructure", "Technical Buyer", 4, "media", "engaged", "Will compare any vendor with the in-house stack."),
        person("senior", "Senior Engineer, GPU Platform", "Influencer", 3, "platform", "contacted", "Knows exactly where capacity runs short."),
        person("dir", "Director, Machine Learning Platform", "Economic Buyer", 5, "media", "unworked", "Decides what stays in-house."),
      ],
      opportunities: [
        opp("burst", "Burst serving for localization models", "media", 800_000, "Discovery", ["lead", "senior"], "Re-engage with one burst workload and a clear exit path.", "lead"),
      ],
      signals: [signal("Localization volume", "Demo: more titles are being localized at launch.", "market-expansion", "weak", "media")],
      intelligence: [
        intel("Developer Tooling", "Strong internal platforms", "Netflix is known for building and open-sourcing its own infrastructure tools. Seller inference: compete on time saved, not on features."),
        intel("Company Scale", "Global streaming service", "Netflix streams series, films, games and live events to members worldwide."),
      ],
    },
    {
      id: "etsy",
      name: "Etsy",
      sector: "Online marketplace",
      tier: 3,
      potentialArr: 1_800_000,
      motion: "search and ranking models",
      lastActivityDaysAgo: 41,
      lastActivity: "Serving questions received from Search ML",
      thesis:
        "Unique, one-off listings make search hard and embeddings valuable. Serving larger ranking models without slowing the page is the opening. Seller hypothesis.",
      units: [
        unit("search", "Search & Recommendations", "data-ai", "Ranking, embeddings and ads relevance.", { size: 1.2, short: "Search ML" }),
        unit("platform", "ML Platform", "infrastructure", "Shared training and serving tools.", {}),
      ],
      stakeholders: [
        person("mgr", "Engineering Manager, Search ML", "Technical Buyer", 4, "search", "engaged", "Asked about tail latency for larger rankers."),
        person("staff", "Staff ML Engineer", "Champion", 3, "platform", "contacted", "Wants fewer serving systems to maintain."),
        person("cto", "Chief Technology Officer", "Economic Buyer", 5, "platform", "unworked", "Approves platform changes."),
      ],
      opportunities: [
        opp("rankers", "Low-latency serving for ranking models", "search", 600_000, "Discovery", ["mgr", "staff"], "Answer the latency questions; offer a side-by-side test.", "staff"),
      ],
      signals: [signal("Search relevance goals", "Demo: relevance goals were raised for the year.", "ai-initiative", "moderate", "search")],
      intelligence: [
        intel("Business Model", "Marketplace for unique goods", "Etsy connects buyers with independent sellers of handmade, vintage and custom items."),
        intel("Engineering Complexity", "Long-tail catalogue", "Seller inference: many listings have little history, so content-based models carry more of the ranking."),
      ],
    },
    {
      id: "lyft",
      name: "Lyft",
      sector: "Mobility",
      tier: 3,
      potentialArr: 1_500_000,
      motion: "support automation",
      lastActivityDaysAgo: 85,
      lastActivity: "Intro call with Manager, ML Platform",
      thesis:
        "Real-time pricing and matching already run on a mature platform, so language models for support are the more open door. Seller hypothesis. The thread has gone cold.",
      units: [
        unit("ml", "ML Platform", "data-ai", "Real-time models for pricing and matching.", { size: 1.1 }),
        unit("support", "Support Engineering", "operations", "Rider and driver support tools.", { short: "Support" }),
        unit("mapping", "Mapping", "product-engineering", "Map and route data; no initiative in this demo.", { dormant: true }),
      ],
      stakeholders: [
        person("mgr", "Manager, ML Platform", "Technical Buyer", 4, "ml", "contacted", "Took an intro call; no follow-up since."),
        person("support-lead", "Lead Engineer, Support Automation", "Champion", 3, "support", "researched", "Wants open models for support replies."),
        person("vp", "VP, Engineering", "Economic Buyer", 5, "ml", "unworked", "Weighs every new vendor against headcount."),
      ],
      opportunities: [
        opp("support", "Open models for support automation", "support", 450_000, "Discovery", ["mgr", "support-lead"], "Re-open with a support-reply cost example.", "support-lead"),
      ],
      signals: [signal("Support cost target", "Demo: support cost per ride is a tracked goal.", "earnings-priority", "weak", "support")],
      intelligence: [
        intel("Business Model", "Rides, bikes and scooters", "Lyft operates a ride-hailing marketplace along with bike and scooter networks."),
        intel("Developer Tooling", "Mature machine-learning platform", "Lyft engineers have written publicly about their internal ML platform. Seller inference: start where that platform is weakest, not strongest."),
      ],
    },
  ],
};
