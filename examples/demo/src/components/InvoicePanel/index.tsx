import useSWR from "swr";

import type { Invoice } from "../../api/types";
import type { PanelBaseProps } from "../Panel";

import { api } from "../../api";
import { keys } from "../../keys";
import { Panel } from "../Panel";

const money = new Intl.NumberFormat("en-US", {
  currency: "USD",
  maximumFractionDigits: 0,
  style: "currency",
});

/** Billing only; the API refuses it to the Team role. */
export function InvoicePanel(base: PanelBaseProps) {
  const key = keys.invoice(base.companyId);
  const swr = useSWR<Invoice>(base.on ? key : null, api.invoice);
  return (
    <Panel {...base} shown={key} swr={swr} title="Invoice">
      {(invoice) => (
        <>
          <div className="big">{money.format(invoice.amount)}</div>
          <div className="sub">{invoice.paid ? "Paid" : "Due Dec 30"}</div>
        </>
      )}
    </Panel>
  );
}
