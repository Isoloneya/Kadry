import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { DataService } from "../../core/data.service";
import { IconComponent } from "../../shared/icon.component";
import { Modal } from "../../shared/modal.component";
@Component({
  imports: [FormsModule, IconComponent, Modal],
  template: `
    <div class="row heading">
      <h1>Довідники</h1>
      <button class="primary" (click)="open()">
        <ico name="plus" />Додати
      </button>
    </div>
    <section class="card">
      <div class="row pad">
        <div class="tabs">
          @for (t of tabs; track t.key) {
            <button [class.chosen]="tab === t.key" (click)="tab = t.key">
              {{ t.title }}
            </button>
          }
        </div>
        @if (tab === "holidays") {
          <input
            type="number"
            aria-label="Рік"
            class="year"
            [(ngModel)]="year"
            min="1900"
            max="9999"
          />
        }
      </div>
      @for (row of items; track row.id || row.date) {
        <div class="row list">
          <div>
            <h3>{{ row.name }}</h3>
            @if (row.date) {
              <p>{{ s.format(row.date) }}</p>
            }
            @if (tab === "leave_types") {
              <p>
                {{ row.paid ? "З оплатою" : "Без оплати" }} ·
                {{
                  row.counts_against_balance
                    ? row.annual_days + " дн. на рік"
                    : "Без ліміту"
                }}
              </p>
            }
          </div>
          <div class="tools">
            <button class="icon" aria-label="Редагувати" (click)="open(row)">
              <ico name="edit" /></button
            ><button
              class="icon"
              aria-label="Видалити"
              (click)="open(row, true)"
            >
              <ico name="delete" />
            </button>
          </div>
        </div>
      } @empty {
        <p class="empty">Записів поки немає. Додайте перший.</p>
      }
    </section>
    @if (item(); as d) {
      <modal-box
        [title]="
          d.remove ? 'Видалити запис?' : d.id ? 'Редагування' : 'Новий запис'
        "
        (close)="item.set(null)"
      >
        <form #form="ngForm" (ngSubmit)="save(d)" class="stack">
          @if (d.remove) {
            <p>{{ d.name }}</p>
          } @else {
            <label
              >Назва<input
                name="name"
                [(ngModel)]="d.name"
                required
                maxlength="80"
            /></label>
            @if (tab === "holidays") {
              <label
                >Дата<input
                  type="date"
                  name="date"
                  [(ngModel)]="d.date"
                  required
              /></label>
            }
            @if (tab === "leave_types") {
              <label class="check"
                ><input type="checkbox" name="paid" [(ngModel)]="d.paid" />З
                оплатою</label
              >
              <label class="check"
                ><input
                  type="checkbox"
                  name="count"
                  [(ngModel)]="d.counts_against_balance"
                />Обмежена кількість днів</label
              >
              @if (d.counts_against_balance) {
                <label
                  >Днів на рік<input
                    type="number"
                    name="annual"
                    required
                    min="1"
                    max="366"
                    [(ngModel)]="d.annual_days"
                /></label>
              }
            }
          }
          <button
            [class]="d.remove ? 'danger' : 'primary'"
            [disabled]="!form.valid || s.busy()"
          >
            {{ d.remove ? "Видалити" : "Зберегти" }}
          </button>
        </form>
      </modal-box>
    }
  `,
})
export class Admin {
  s = inject(DataService);
  tabs = [
    { key: "holidays", title: "Свята" },
    { key: "leave_types", title: "Типи відсутностей" },
    { key: "departments", title: "Підрозділи" },
  ];
  tab = "holidays";
  year = this.s.year;
  item = signal<any>(null);
  get items(): any[] {
    return this.tab === "departments"
      ? this.s.data.departments
      : this.tab === "leave_types"
        ? this.s.data.types
        : this.s.data.holidays.filter((h) =>
            h.date.startsWith(String(this.year)),
          );
  }
  open(row: any = {}, remove = false) {
    this.item.set({
      paid: false,
      counts_against_balance: false,
      annual_days: 0,
      ...row,
      id: row.id || row.date,
      remove,
      table: this.tab,
    });
  }
  async save(d: any) {
    if (
      await this.s.save(
        "directory",
        d,
        d.remove ? "Запис видалено" : "Зміни збережено",
      )
    ) {
      if (d.date) this.year = +d.date.slice(0, 4);
      this.item.set(null);
    }
  }
}
