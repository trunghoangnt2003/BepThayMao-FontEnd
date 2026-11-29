import { Component } from '@angular/core';
import { TelegramAccountLink } from './telegram-account-link';

/** Manager's single place for third-party links; Owner gets the same section inside the Telegram connections page. */
@Component({
  selector: 'adm-integrations-page',
  imports: [TelegramAccountLink],
  template: `
    <h1 tabindex="-1">{{ title }}</h1>
    <section aria-labelledby="mine-title">
      <h2 id="mine-title">Telegram của tôi</h2>
      <adm-telegram-account-link />
    </section>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--space-lg);
      max-width: 40rem;
    }
    section {
      display: grid;
      gap: var(--space-sm);
    }
  `,
})
export class IntegrationsPage {
  protected readonly title = 'Liên kết bên thứ 3';
}
