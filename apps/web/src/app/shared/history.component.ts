import { Component, inject, Input, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { DataService, Leave } from "../core/data.service";
import { IconComponent } from "./icon.component";
import { Modal } from "./modal.component";
@Component({
  selector: "history-list",
  imports: [FormsModule, IconComponent, Modal],
  template: `
    <section class="card tablecard">
      <div class="row pad">
        <h2>{{ approvals ? "Заявки команди" : "Історія заявок" }}</h2>
        <div class="tools filters">
          <select
            aria-label="Тип відсутності"
            [(ngModel)]="kind"
            (ngModelChange)="page = 0"
          >
            <option value="">Усі типи</option>
            @for (t of s.data.types; track t.id) {
              <option [value]="t.id">{{ t.name }}</option>
            }
          </select>
          <select
            aria-label="Статус"
            [(ngModel)]="status"
            (ngModelChange)="page = 0"
          >
            <option value="">Усі статуси</option>
            @for (st of keys; track st) {
              <option [value]="st">{{ s.statuses[st] }}</option>
            }
          </select>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            @if (approvals) {
              <th>Працівник</th>
            }
            <th>Тип відсутності</th>
            <th>
              <button class="sort" (click)="sort('starts_on')">
                Період <ico name="sort" [size]="14" />
              </button>
            </th>
            <th>
              <button class="sort" (click)="sort('working_days')">
                Днів <ico name="sort" [size]="14" />
              </button>
            </th>
            <th>Статус</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (r of filtered.slice(offset, offset + 6); track r.id) {
            <tr (click)="open(r)">
              @if (approvals) {
                <td>{{ s.person(r.employee_id).full_name }}</td>
              }
              <td>
                <div class="tools">
                  <span class="symbol {{ themes[(r.leave_type_id - 1) % 3] }}"
                    ><ico
                      [name]="themes[(r.leave_type_id - 1) % 3]"
                      [size]="17" /></span
                  >{{ s.type(r.leave_type_id).name }}
                </div>
              </td>
              <td>{{ period(r) }}</td>
              <td>
                {{ r.working_days }}
                <span class="mobile">{{ s.daysLabel(r.working_days) }}</span>
              </td>
              <td>
                <span class="badge {{ r.status }}">{{
                  s.statuses[r.status]
                }}</span>
              </td>
              <td>
                <button
                  class="icon"
                  [attr.aria-label]="'Відкрити заявку №' + r.id"
                >
                  <ico name="right" [size]="17" />
                </button>
              </td>
            </tr>
          }
        </tbody>
      </table>
      @if (!filtered.length) {
        <div class="empty">
          <ico name="requests" [size]="30" />
          <h3>Заявок немає</h3>
          <p>
            {{
              kind || status
                ? "За вибраними умовами заявок поки немає."
                : person === s.me.id && !approvals
                  ? "Створіть першу заявку, щоб відстежувати її статус."
                  : "Тут з’являться подані заявки."
            }}
          </p>
        </div>
      } @else {
        <footer class="row">
          <span
            >{{ offset + 1 }}–{{ Math.min(offset + 6, filtered.length) }} із
            {{ filtered.length }}</span
          >
          <div class="tools">
            <button
              class="icon outlined"
              aria-label="Попередня сторінка"
              [disabled]="offset === 0"
              (click)="page = offset / 6 - 1"
            >
              <ico name="left" [size]="16" /></button
            >{{ offset / 6 + 1
            }}<button
              class="icon outlined"
              aria-label="Наступна сторінка"
              [disabled]="offset + 6 >= filtered.length"
              (click)="page = page + 1"
            >
              <ico name="right" [size]="16" />
            </button>
          </div>
        </footer>
      }
    </section>
    @if (selected(); as r) {
      <modal-box [title]="'Заявка №' + r.id" (close)="selected.set(null)">
        <div class="row">
          <strong>{{ s.person(r.employee_id).full_name }}</strong><span
            class="badge {{ r.status }}"
            >{{ s.statuses[r.status] }}</span
          >
        </div>
        <div class="summary">
          <strong>{{ s.type(r.leave_type_id).name }}</strong>
          <p>
            {{ period(r) }} · {{ r.working_days }}
            {{ s.daysLabel(r.working_days) }}
          </p>
        </div>
        @if (r.comment) {
          <p>{{ r.comment }}</p>
        }
        @if (r.decision) {
          <div>
            <strong>Коментар до рішення</strong>
            <p>{{ r.decision }}</p>
          </div>
        }
        <div class="log">
          <h3>Історія змін</h3>
          @for (a of s.data.audit; track $index) {
            @if (a.entity_id === r.id) {
              <p>{{ dateTime(a.created_at) }} · {{ s.statuses[a.action] }}</p>
            }
          }
        </div>
        @if (approvals && r.status === "pending") {
          <label
            >Коментар до рішення<textarea
              rows="3"
              maxlength="500"
              [(ngModel)]="note"
            ></textarea>
          </label>
          <div class="actions">
            <button
              class="danger"
              [disabled]="s.busy()"
              (click)="decide(r, false)"
            >
              Відхилити</button
            ><button
              class="primary"
              [disabled]="s.busy()"
              (click)="decide(r, true)"
            >
              <ico name="check" />Погодити
            </button>
          </div>
        }
        @if (
          r.employee_id === s.me.id &&
          ["pending", "approved"].includes(r.status) &&
          r.starts_on > s.data.today
        ) {
          <button
            class="danger"
            [disabled]="s.busy()"
            (click)="confirm ? cancel(r) : (confirm = true)"
          >
            {{ confirm ? "Підтвердити скасування" : "Скасувати заявку" }}
          </button>
        }
      </modal-box>
    }
  `,
})
export class History {
  s = inject(DataService);
  @Input() person = this.s.me.id;
  @Input() approvals = false;
  keys = Object.keys(this.s.statuses) as Leave["status"][];
  themes = ["vacation", "sick", "free"];
  Math = Math;
  page = 0;
  kind = "";
  status = "";
  note = "";
  confirm = false;
  selected = signal<Leave | null>(null);
  order: keyof Leave = "id";
  direction = -1;
  ngOnInit() {
    if (this.approvals) this.status = "pending";
  }
  get filtered() {
    return this.s.data.requests
      .filter(
        (r) =>
          (this.approvals
            ? r.employee_id !== this.s.me.id
            : r.employee_id === this.person) &&
          (!this.kind || r.leave_type_id === +this.kind) &&
          (!this.status || r.status === this.status),
      )
      .sort((a, b) =>
        a[this.order] === b[this.order]
          ? 0
          : a[this.order] > b[this.order]
            ? this.direction
            : -this.direction,
      );
  }
  get offset() {
    return Math.min(
      this.page * 6,
      Math.max(0, Math.floor((this.filtered.length - 1) / 6) * 6),
    );
  }
  sort(field: keyof Leave) {
    this.direction = this.order === field ? -this.direction : 1;
    this.order = field;
    this.page = 0;
  }
  period(r: Leave) {
    return (
      this.s.format(r.starts_on) +
      (r.starts_on === r.ends_on ? "" : " – " + this.s.format(r.ends_on))
    );
  }
  dateTime(d: string) {
    return new Date(d).toLocaleString("uk-UA", {
      timeZone: "Europe/Kyiv",
      dateStyle: "short",
      timeStyle: "short",
    });
  }
  open(r: Leave) {
    this.note = "";
    this.confirm = false;
    this.selected.set(r);
  }
  async decide(r: Leave, approve: boolean) {
    const result = await this.s.save(
      "decide",
      { id: r.id, approve, comment: this.note },
      approve ? "Заявку погоджено" : "Заявку відхилено",
    );
    this.finish(r, result);
  }
  async cancel(r: Leave) {
    const result = await this.s.save(
      "cancel",
      { id: r.id },
      "Заявку скасовано",
    );
    this.finish(r, result);
  }
  finish(r: Leave, result: unknown) {
    if (result || !this.s.state()) this.selected.set(null);
    else {
      const current = this.s.data.requests.find((item) => item.id === r.id);
      if (current?.status !== r.status) this.selected.set(current ?? null);
    }
  }
}
