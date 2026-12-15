import type { User } from "firebase/auth";

export class AuthLifecycle {
  private controller = new AbortController();
  private user: User | null = null;
  private blocked = false;
  private version = 0;

  get generation() { return this.version; }
  get signal() { return this.controller.signal; }
  get signingOut() { return this.blocked; }

  private replace(user: User | null) {
    const old = this.controller;
    this.version++;
    this.user = user;
    this.controller = new AbortController();
    old.abort();
  }

  observe(user: User | null) {
    if (this.blocked) return false;
    // Token refreshes on the same Firebase instance preserve the session.
    if (user && this.user === user) return false;
    this.replace(user);
    return true;
  }

  invalidate() { this.replace(null); }

  blockLogout() {
    this.blocked = true;
    this.invalidate();
  }

  finishLogout() {
    this.invalidate();
    this.blocked = false;
  }

  matches(user: User | null, generation: number) {
    return !this.blocked && !!user && this.user === user && generation === this.version;
  }
}

export const authSession = new AuthLifecycle();
