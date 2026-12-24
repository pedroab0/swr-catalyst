import type { Cache, ScopedMutator } from "swr";
import useSWR from "swr";

import type { CacheTarget, MutateCacheOptions, SWRKey } from "./index";

import { extractSWRKey } from "../utils/extractSWRKey";
import { mutateByGroup } from "../utils/mutateByGroup";
import { mutateById } from "../utils/mutateById";
import { resetCache } from "../utils/resetCache";

import { useCache } from "../hooks/useCache";

type Member = { id: string; name: string };
type User = { name: string };

declare const member: Member;
declare const addMember: (member: Member) => Promise<Member>;
declare const removeMember: (id: string) => Promise<void>;
declare const members: (companyId: string) => SWRKey<string, Member[]>;
declare const invoice: (id: number) => SWRKey<{ invoiceId: number }>;

/** Compiled by `tsc`, never run: the calls below would touch the global cache. */
const typesOnly = (_check: () => unknown) => expect(true).toBe(true);

describe("types", () => {
  it("SWRKey: params is typed in the fetcher, and required when its type is given", () =>
    typesOnly(() => {
      useSWR(invoice(1), ({ params }) =>
        expectTypeOf(params).toEqualTypeOf<{ invoiceId: number }>()
      );
      // @ts-expect-error params is required
      const missing: SWRKey<{ invoiceId: number }> = { id: "invoice" };
      const untyped: SWRKey[] = [{ id: "me" }, null, invoice(1), members("c1")];
      const asConst = {
        group: ["a", "b"],
        id: "x",
      } as const satisfies SWRKey;
      return [missing, untyped, asConst];
    }));

  it("targets: accept annotated keys, null and readonly lists, and reject typos", () =>
    typesOnly(() => {
      const groups = ["members", "billing"] as const;
      mutateById(invoice(1));
      mutateById([invoice(1), members("c1"), "me", null]);
      mutateById(["me", { id: "invoice" }] as const);
      mutateByGroup(groups);
      resetCache(groups);
      // @ts-expect-error a typo in params would reach every entry of the id
      mutateById({ id: "invoice", param: { invoiceId: 2 } });
    }));

  it("data: a key with a data type gives it to the callbacks and to useCache", () =>
    typesOnly(() => {
      expectTypeOf(useCache(members("c1"))).toEqualTypeOf<
        Member[] | undefined
      >();
      mutateById(members("c1"), addMember(member), {
        optimisticData: (_, shown) => {
          expectTypeOf(shown).toEqualTypeOf<Member[] | undefined>();
          return shown && [...shown, member];
        },
        populateCache: (result, current) => {
          expectTypeOf(result).toEqualTypeOf<Member>();
          return current && [...current, result];
        },
      });
    }));

  it("data: without a data type, the defaults of 1.0 stay", () =>
    typesOnly(() => {
      const target = "me" as CacheTarget;
      expectTypeOf(useCache("me")).toBeUnknown();
      expectTypeOf(useCache(invoice(1))).toBeUnknown();
      expectTypeOf(useCache<User>("me")).toEqualTypeOf<User | undefined>();
      mutateById(target, (current) => {
        expectTypeOf(current).toBeAny();
        return current;
      });
      mutateById<Member[], void>("members", removeMember("m1"), {
        optimisticData: (_, shown) => shown?.filter(({ id }) => id !== "m1"),
        populateCache: false,
      });
      // @ts-expect-error the response is one member, not the list: TResult is missing
      mutateById<Member[]>("members", addMember(member));
    }));

  it("callbacks receive the key, and mutate accepts the one from useSWRConfig", () =>
    typesOnly(() => {
      type Revalidate = Extract<
        MutateCacheOptions<User>["revalidate"],
        (...args: never[]) => unknown
      >;
      expectTypeOf<Parameters<Revalidate>>().toEqualTypeOf<
        [data: User, key: NonNullable<SWRKey>]
      >();
      expectTypeOf<MutateCacheOptions["mutate"]>().toEqualTypeOf<
        ScopedMutator | undefined
      >();
    }));

  it("extractSWRKey: accepts what cache.keys() returns", () =>
    typesOnly((cache = {} as Cache) => {
      const keys = [...cache.keys()].map((key) => extractSWRKey(key));
      expectTypeOf(keys[0]).toEqualTypeOf<SWRKey>();
    }));
});
