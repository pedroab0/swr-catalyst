import type { SWRKey } from "swr-catalyst";

type Company = { companyId: string };
type Key<T> = NonNullable<SWRKey<T>>;

/** The shape every key below shares, as panels print and match it. */
export type DemoKey = {
  group?: string | string[];
  id: string;
  params?: Record<string, string>;
};

// The role is left out on purpose: changing it keeps every key, so the cache must be reset.
export const keys = {
  invoice: (companyId: string): Key<Company> => ({
    group: "billing",
    id: "invoice",
    params: { companyId },
  }),
  me: { id: "me" } satisfies Key<never>,
  member: (
    companyId: string,
    memberId: string
  ): Key<Company & { memberId: string }> => ({
    id: "member",
    params: { companyId, memberId },
  }),
  members: (companyId: string): Key<Company> => ({
    group: "members",
    id: "members",
    params: { companyId },
  }),
  pending: (companyId: string): Key<Company> => ({
    group: ["members", "billing"],
    id: "pending",
    params: { companyId },
  }),
};
