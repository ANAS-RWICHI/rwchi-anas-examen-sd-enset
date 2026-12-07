import { Component, computed, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';

interface Beneficiary { id: string; name: string; firstName: string; rib: string; type: string; }
interface Transfer {
  id: string; beneficiaryId: string; sourceRib: string; amount: number;
  description: string; date: string; type: string; status: string;
}
interface Message { from: 'user' | 'bot'; text: string; mode?: string; }

@Component({
  selector: 'bank-app',
  imports: [FormsModule],
  template: `
    <header class="topbar">
      <div class="brand"><span class="logo">E</span><div><strong>ENSET Bank</strong><small>Bénéficiaires et virements</small></div></div>
      <button type="button" class="ghost" (click)="refresh()">Actualiser les listes</button>
    </header>

    <main>
      <p role="status" class="notice" [class.error]="isError()">{{ notice() }}</p>

      <div class="stats">
        <div class="stat"><span>Bénéficiaires</span><strong>{{ beneficiaries().length }}</strong></div>
        <div class="stat"><span>Virements</span><strong>{{ transfers().length }}</strong></div>
        <div class="stat"><span>En attente</span><strong>{{ pending() }}</strong></div>
        <div class="stat accent"><span>Montant exécuté</span><strong>{{ money(executed()) }}</strong></div>
      </div>

      <div class="grid">
        <section class="card">
          <h2>Bénéficiaires</h2>
          <form (ngSubmit)="createBeneficiary()" class="form">
            <label>Nom <input name="name" [(ngModel)]="beneficiary.name" required></label>
            <label>Prénom <input name="firstName" [(ngModel)]="beneficiary.firstName" required></label>
            <label class="wide">RIB <input name="rib" [(ngModel)]="beneficiary.rib" pattern="[0-9]{24}" placeholder="24 chiffres" required></label>
            <label>Type <select name="kind" [(ngModel)]="beneficiary.type"><option value="PHYSICAL">Physique</option><option value="LEGAL">Morale</option></select></label>
            <button>Ajouter</button>
          </form>
          <table>
            <thead><tr><th>Nom complet</th><th>RIB</th><th>Type</th></tr></thead>
            <tbody>
              @for (entry of beneficiaries(); track entry.id) {
                <tr><td>{{ entry.firstName }} {{ entry.name }}</td><td class="mono">{{ entry.rib }}</td>
                  <td><span class="badge" [class]="entry.type">{{ entry.type === 'LEGAL' ? 'Morale' : 'Physique' }}</span></td></tr>
              } @empty { <tr><td colspan="3" class="empty">Aucun bénéficiaire</td></tr> }
            </tbody>
          </table>
        </section>

        <section class="card">
          <h2>Nouveau virement</h2>
          <form (ngSubmit)="createTransfer()" class="form">
            <label class="wide">Bénéficiaire <select name="beneficiaryId" [(ngModel)]="transfer.beneficiaryId" required>
              <option value="">Choisir</option>
              @for (entry of beneficiaries(); track entry.id) { <option [value]="entry.id">{{ entry.firstName }} {{ entry.name }}</option> }
            </select></label>
            <label class="wide">RIB débité <input name="sourceRib" [(ngModel)]="transfer.sourceRib" required></label>
            <label>Montant (DH) <input type="number" min="100.01" step="0.01" name="amount" [(ngModel)]="transfer.amount" required></label>
            <label>Date <input type="date" name="date" [(ngModel)]="transfer.date" required></label>
            <label class="wide">Description <input name="description" [(ngModel)]="transfer.description"></label>
            <label>Type <select name="type" [(ngModel)]="transfer.type"><option value="NORMAL">Normal</option><option value="INSTANT">Instantané</option></select></label>
            <button>Créer</button>
          </form>
          <p class="hint">Montant strictement supérieur à 100 DH, dans la limite du solde disponible.</p>
        </section>
      </div>

      <section class="card">
        <h2>Virements</h2>
        <table class="transfers">
          <thead><tr><th>Bénéficiaire</th><th>Description</th><th>Date</th><th>Type</th><th class="num">Montant</th><th>Statut</th><th></th></tr></thead>
          <tbody>
            @for (entry of transfers(); track entry.id) {
              <tr>
                <td>{{ nameOf(entry.beneficiaryId) }}</td><td>{{ entry.description }}</td><td>{{ entry.date }}</td>
                <td>{{ entry.type === 'INSTANT' ? 'Instantané' : 'Normal' }}</td>
                <td class="num">{{ money(entry.amount) }}</td>
                <td><span class="badge" [class]="entry.status">{{ entry.status }}</span></td>
                <td class="actions">@if (entry.status === 'PENDING') {
                  <button class="small ok" (click)="update(entry.id, 'EXECUTED')">Exécuter</button>
                  <button class="small ko" (click)="update(entry.id, 'REJECTED')">Rejeter</button>
                  <button class="small neutral" (click)="update(entry.id, 'CANCELED')">Annuler</button>
                }</td>
              </tr>
            } @empty { <tr><td colspan="7" class="empty">Aucun virement</td></tr> }
          </tbody>
        </table>
      </section>

      <section class="card chat">
        <h2>Assistant</h2>
        <div class="thread">
          @for (entry of messages(); track $index) {
            <div class="msg" [class]="entry.from">@if (entry.mode) {<small>{{ entry.mode === 'model' ? 'Modèle IA via MCP' : 'Mode local via MCP' }}</small>}{{ entry.text }}</div>
          } @empty { <p class="empty">Posez une question sur vos bénéficiaires ou vos virements.</p> }
          @if (thinking()) { <div class="msg bot typing">…</div> }
        </div>
        <form (ngSubmit)="chat()" class="ask"><label>Question <input name="message" [(ngModel)]="message" required></label><button>Envoyer</button></form>
      </section>
    </main>
  `
})
class BankApp {
  readonly beneficiaries = signal<Beneficiary[]>([]);
  readonly transfers = signal<Transfer[]>([]);
  readonly messages = signal<Message[]>([]);
  readonly notice = signal('');
  readonly thinking = signal(false);
  readonly isError = computed(() => this.notice().startsWith('Erreur'));
  readonly pending = computed(() => this.transfers().filter(t => t.status === 'PENDING').length);
  readonly executed = computed(() => this.transfers().filter(t => t.status === 'EXECUTED').reduce((sum, t) => sum + Number(t.amount), 0));
  beneficiary = { name: '', firstName: '', rib: '', type: 'PHYSICAL' };
  transfer = { beneficiaryId: '', sourceRib: '', amount: 101, description: '', date: '', type: 'NORMAL' };
  message = '';

  constructor() { void this.refresh(); }

  money(value: number) {
    return Number(value).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' DH';
  }

  nameOf(id: string) {
    const entry = this.beneficiaries().find(b => b.id === id);
    return entry ? entry.firstName + ' ' + entry.name : id;
  }

  async refresh() {
    await this.run(async () => {
      const [beneficiaries, transfers] = await Promise.all([
        this.request('/api/beneficiaries'), this.request('/api/transfers')
      ]);
      this.beneficiaries.set(beneficiaries);
      this.transfers.set(transfers);
      this.notice.set('Listes actualisées.');
    });
  }

  createBeneficiary() { return this.submit('/api/beneficiaries', 'POST', this.beneficiary); }
  createTransfer() { return this.submit('/api/transfers', 'POST', this.transfer); }
  update(id: string, status: string) { return this.submit('/api/transfers/' + id + '/status', 'PATCH', { status }); }

  private submit(path: string, method: string, body: object) {
    return this.run(async () => {
      await this.request(path, method, body);
      this.notice.set('Commande acceptée. Actualise après la mise à jour de la projection.');
    });
  }

  chat() {
    const question = this.message;
    this.messages.update(list => [...list, { from: 'user', text: question }]);
    this.message = '';
    this.thinking.set(true);
    return this.run(async () => {
      try {
        const result = await this.request('/api/chat', 'POST', { message: question });
        this.messages.update(list => [...list, { from: 'bot', text: result.answer.replace(/\*\*/g, ''), mode: result.mode }]);
      } finally { this.thinking.set(false); }
    });
  }

  private async run(action: () => Promise<void>) {
    try { await action(); }
    catch (error) { this.notice.set(error instanceof Error ? error.message : 'Erreur réseau'); }
  }

  private async request(path: string, method = 'GET', body?: object) {
    const response = await fetch(path, { method, ...(body && {
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }) });
    if (!response.ok) throw new Error('Erreur HTTP ' + response.status + ' sur ' + path);
    const text = await response.text();
    return text ? JSON.parse(text) : undefined;
  }
}

void bootstrapApplication(BankApp);
