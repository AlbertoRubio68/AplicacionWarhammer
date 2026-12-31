import { Component, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { MatSidenav } from '@angular/material/sidenav';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatListModule } from '@angular/material/list';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatButtonModule,
    MatListModule,
  ],
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly title = signal('Codex Artificis');
  protected readonly subtitle = signal('Cuaderno de pintura');
  protected readonly isHandset = signal(false);
  protected readonly sidenav = viewChild<MatSidenav>('sidenav');
  protected readonly authorized = signal(false);
  private readonly session = new AbortController();
  private readonly channel = new BroadcastChannel('codex-session');
  private expiry?: number;

  private lock(): void {
    this.session.abort();
    window.clearTimeout(this.expiry);
    this.authorized.set(false);
  }

  protected logout(): void {
    this.lock();
    this.channel.postMessage('logout');
    location.replace('/cdn-cgi/access/logout?ngsw-bypass=true');
  }

  private async checkSession(): Promise<void> {
    try {
      const { signal } = this.session;
      const result = await fetch('/api/session', {
        signal, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
        headers: { 'ngsw-bypass': 'true' },
      });
      if (!result.ok) return this.lock();
      const { expires } = await result.json();
      const remaining = expires * 1000 - Date.now();
      if (signal.aborted || !Number.isSafeInteger(expires) || remaining <= 0) return this.lock();
      this.expiry = window.setTimeout(() => this.lock(), Math.min(remaining, 2147483647));
      this.authorized.set(true);
    } catch {
      this.lock();
    }
  }

  constructor() {
    this.channel.onmessage = () => this.lock();
    const hide = () => {
      document.documentElement.hidden = true;
      this.lock();
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) location.reload();
    };
    window.addEventListener('pagehide', hide);
    window.addEventListener('pageshow', restore);
    inject(DestroyRef).onDestroy(() => {
      this.lock();
      this.channel.close();
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('pageshow', restore);
    });
    void this.checkSession();
    // RxJS: observamos el punto de ruptura para alternar cajón "over"/"side".
    this.breakpoints.observe('(max-width: 959px)').pipe(takeUntilDestroyed()).subscribe((result) => {
      this.isHandset.set(result.matches);
    });
  }

  protected closeOnNavigate(): void {
    if (this.isHandset()) {
      this.sidenav()?.close();
    }
  }
}
