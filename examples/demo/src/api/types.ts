export type Role = "manager" | "team";
export type Session = { companyId: string; role: Role };
export type Me = { name: string };
export type Member = { email: string; id: string; name: string };
export type Invoice = { amount: number; paid: boolean };

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
