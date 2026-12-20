import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { DataService } from "../../core/data.service";
import { IconComponent } from "../../shared/icon.component";
type Row = {
  person: string;
  department: string;
  kind: string;
  begins: string;
  ends: string;
  days: number;
};
@Component({
  imports: [FormsModule, IconComponent],
  template: ` <h1>Звіти</h1>
    <section class="card tablecard">
      <div class="row pad">
        <h2>Погоджені відсутності</h2>
        <button
          class="primary"
          [disabled]="!rows().length"
          (click)="download()"
        >
          <ico name="download" />Завантажити CSV
        </button>
      </div>
      <form class="tools pad filters" (ngSubmit)="run()">
        <label
          >Від<input
            type="date"
            [(ngModel)]="start"
            name="from"
            (ngModelChange)="clear()" /></label
        ><label
          >До<input
            type="date"
            [(ngModel)]="end"
            name="to"
            (ngModelChange)="clear()" /></label
        ><button
          class="outlined"
          [disabled]="s.busy() || !start || !end || end < start"
        >
          Сформувати
        </button>
      </form>
      @if (end < start) {
        <p class="error pad">Перевірте порядок дат.</p>
      }
      <table>
        <thead>
          <tr>
            @for (h of headers; track h) {
              <th>{{ h }}</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (r of rows(); track $index) {
            <tr>
              <td>{{ r.person }}</td>
              <td>{{ r.department }}</td>
              <td>{{ r.kind }}</td>
              <td>{{ s.format(r.begins) }}</td>
              <td>{{ s.format(r.ends) }}</td>
              <td>{{ r.days }} {{ s.daysLabel(r.days) }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (!rows().length) {
        <p class="empty">
          {{
            ready()
              ? "За цей період немає погоджених відсутностей."
              : "Виберіть період і сформуйте звіт."
          }}
        </p>
      }
    </section>`,
})
export class Reports {
  s = inject(DataService);
  start = this.s.year + "-01-01";
  end = this.s.year + "-12-31";
  rows = signal<Row[]>([]);
  ready = signal(false);
  headers = [
    "Працівник",
    "Підрозділ",
    "Тип",
    "Початок",
    "Завершення",
    "Робочі дні",
  ];
  clear() {
    this.rows.set([]);
    this.ready.set(false);
  }
  async run() {
    const { start, end } = this;
    const result = await this.s.save("report", { start, end }, "", false);
    if (result && start === this.start && end === this.end) {
      this.rows.set(result.rows);
      this.ready.set(true);
    }
  }
  download() {
    const csv = [
      this.headers,
      ...this.rows().map((r) => [
        r.person,
        r.department,
        r.kind,
        r.begins,
        r.ends,
        r.days,
      ]),
    ]
      .map((row) =>
        row
          .map(
            (cell) =>
              '"' +
              String(cell)
                .replace(/^\s*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(";"),
      )
      .join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "Kadry-" + this.start + "-" + this.end + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
