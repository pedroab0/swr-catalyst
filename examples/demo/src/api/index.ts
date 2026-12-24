import type { Me, Member, Session } from "./types";

import { firstSession, seed } from "./data";
import { ApiError } from "./types";

let db = seed();
let session: Session | null = firstSession;
let failNext = false;
const fetches: Record<string, number> = {};

// ?delay= lets tests run without the 600 ms a person needs to see the change.
const latency = () =>
  new Promise((resolve) =>
    setTimeout(
      resolve,
      Number(new URLSearchParams(location.search).get("delay") ?? 600)
    )
  );

async function request<T>(write: boolean, run: (s: Session) => T) {
  // Taken before the wait, like the token a real request leaves with.
  const sent = session;
  const fails = write && failNext;
  if (write) {
    failNext = false;
  }
  await latency();
  if (!sent) {
    throw new ApiError(401, "Not logged in");
  }
  if (fails) {
    throw new ApiError(500, "Internal Server Error");
  }
  return structuredClone(run(sent));
}

function read<T>(resource: string, run: (s: Session) => T) {
  fetches[resource] = (fetches[resource] ?? 0) + 1;
  return request(false, run);
}

const company = (companyId: string) => db[companyId as keyof typeof db];

type Params<T> = { params: T };
type CompanyParams = Params<{ companyId: string }>;

function findMember(companyId: string, memberId: string) {
  const found = company(companyId).members.find((m) => m.id === memberId);
  if (!found) {
    throw new ApiError(404, "Member not found");
  }
  return found;
}

/**
 * In-memory API: two companies, a session checked on every call, latency,
 * failures on demand and a fetch counter per resource.
 */
export const api = {
  addMember: (member: Member) =>
    request(true, ({ companyId }) => {
      company(companyId).members.push(member);
      company(companyId).pending += 1;
      return member;
    }),
  failNext: () => {
    failNext = true;
  },
  fetched: (resource: string) => fetches[resource] ?? 0,
  invoice: ({ params }: CompanyParams) =>
    read("invoice", ({ role }) => {
      if (role === "team") {
        throw new ApiError(403, "The Team role can't see billing");
      }
      return company(params.companyId).invoice;
    }),
  me: () => read("me", (): Me => ({ name: "Ana" })),
  member: ({ params }: Params<{ companyId: string; memberId: string }>) =>
    read("member", () => findMember(params.companyId, params.memberId)),
  members: ({ params }: CompanyParams) =>
    read("members", () => company(params.companyId).members),
  payInvoice: () =>
    request(true, ({ companyId, role }) => {
      if (role === "team") {
        throw new ApiError(403, "The Team role can't pay invoices");
      }
      company(companyId).pending = 0;
      company(companyId).invoice.paid = true;
    }),
  pending: ({ params }: CompanyParams) =>
    read("pending", () => company(params.companyId).pending),
  renameMember: (memberId: string, name: string) =>
    request(true, ({ companyId }) => {
      const member = findMember(companyId, memberId);
      member.name = name;
      return member;
    }),
  reset: () => {
    db = seed();
    session = firstSession;
    failNext = false;
    for (const resource of Object.keys(fetches)) {
      delete fetches[resource];
    }
  },
  setSession: (next: Session | null) => {
    session = next;
  },
};
