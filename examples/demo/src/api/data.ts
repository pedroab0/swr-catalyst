import type { Member, Session } from "./types";

export const firstSession: Session = { companyId: "acme", role: "manager" };

export const person = (id: string, companyId: string): Member => ({
  email: `${id}@${companyId}.test`,
  id,
  name: id[0].toUpperCase() + id.slice(1),
});

/** A fresh copy of both companies, so the API can be reset between tests. */
export const seed = () => ({
  acme: {
    invoice: { amount: 1240, paid: false },
    members: ["bruno", "carla", "davi"].map((id) => person(id, "acme")),
    pending: 1,
  },
  globex: {
    invoice: { amount: 860, paid: false },
    members: ["eva", "felipe"].map((id) => person(id, "globex")),
    pending: 0,
  },
});
