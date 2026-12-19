import type PocketBase from "pocketbase";

declare global {
  namespace App {
    interface Error {
      message: string;
      code?: string;
      requestId?: string;
    }
    interface Locals {
      requestId?: string;
      pb: PocketBase;
      user: {
        id: string;
        email: string;
        name?: string;
        username?: string;
        role: string;
        roles: string[];
        isAdmin: boolean;
        token: string;
      } | null;
    }
  }
}

export {};
