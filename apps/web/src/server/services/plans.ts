export const PLANS = [
  { id: "community", name: "Community", price: 0, blurb: "The open spec, SDK, CLI, GitHub Action and this self-hosted registry.", features: ["Unlimited local decisions", "node:sqlite idempotency store", "Signed evidence chains", "Apache-2.0"] },
  { id: "pro", name: "Pro", price: 49, blurb: "Hosted registry and audit log for one product team.", features: ["100 contracts", "50,000 decisions / month", "90-day evidence archive", "Email support"] },
  { id: "team", name: "Team", price: 149, blurb: "For teams running agents that move money or data.", features: ["500 contracts", "500,000 decisions / month", "Policy packs per environment", "1-year archive, audit export"] },
  { id: "scale", name: "Scale", price: 399, blurb: "For platforms running agents across many tenants.", features: ["Unlimited contracts", "5M decisions / month", "3-year archive", "Signed compliance exports"] }
] as const;
