import { Component, inject } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { BreakpointObserver } from "@angular/cdk/layout";
import { toSignal } from "@angular/core/rxjs-interop";
import { shift, iso } from "@kadry/rules";
import { DataService } from "../../core/data.service";
import { IconComponent } from "../../shared/icon.component";
import { Modal } from "../../shared/modal.component";
@Component({
  imports: [FormsModule, IconComponent, Modal],
  template: `
    <div class="row heading">
      <h1>Календар</h1>
      <select aria-label="Підрозділ" [(ngModel)]="department">
        <option value="">{{ s.hr ? "Усі підрозділи" : "Моя команда" }}</option>
        @for (d of units; track d.id) {
          <option [value]="d.id">{{ d.name }}</option>
        }
      </select>
    </div>
    <section class="card">
      <div class="row pad calhead">
        <h2>{{ title }}</h2>
        <div class="tools">
          <button class="outlined" (click)="date = s.data.today">
            Сьогодні</button
          ><button class="icon outlined" aria-label="Назад" (click)="move(-1)">
            <ico name="left" /></button
          ><button class="icon outlined" aria-label="Вперед" (click)="move(1)">
            <ico name="right" />
          </button>
        </div>
      </div>
      <div class="calendar">
        @for (w of week; track w) {
          <strong>{{ w }}</strong>
        }
        @for (day of days; track day) {
          <button
            [class.muted]="day.slice(0, 7) !== date.slice(0, 7) && !mobile"
            [class.weekend]="weekend(day)"
            [class.current]="day === s.data.today"
            (click)="selected = day"
          >
            <b
              >{{ +day.slice(-2)
              }}<span class="mobile">
                · {{ week[(newDate(day).getUTCDay() + 6) % 7] }}</span
              ></b
            >
            @if (holiday(day); as h) {
              <small>{{ h.name }}</small>
            }
            @let people = absent(day);
            @for (
              p of people.slice(0, mobile ? people.length : 2);
              track p.id
            ) {
              <span class="event" [class.multi]="people.length > 1">{{
                p.full_name
              }}</span>
            }
            @if (people.length > 2 && !mobile) {
              <small>Ще {{ people.length - 2 }}</small>
            }
            @if (!people.length && mobile) {
              <small>Немає відсутніх</small>
            }
          </button>
        }
      </div>
      <div class="legend tools">
        <span>Відсутність</span><span>Збіг дат</span><span>Свято</span>
      </div>
    </section>
    @if (selected) {
      <modal-box [title]="s.format(selected)" (close)="selected = ''">
        @if (holiday(selected); as h) {
          <h3>{{ h.name }}</h3>
        }
        @for (p of absent(selected); track p.id) {
          <div>
            <strong>{{ p.full_name }}</strong>
            <p>
              {{ s.department(p.department_id) }} ·
              {{ s.format(p.starts_on) }} – {{ s.format(p.ends_on) }}
            </p>
          </div>
        } @empty {
          <p>На цей день погоджених відсутностей немає.</p>
        }
      </modal-box>
    }
  `,
})
export class Calendar {
  s = inject(DataService);
  small = toSignal(inject(BreakpointObserver).observe("(max-width: 760px)"));
  get mobile() {
    return this.small()?.matches;
  }
  selected = "";
  department = "";
  week = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"];
  date = this.s.data.today;
  newDate = (s: string) => new Date(s);
  weekend = (s: string) => [0, 6].includes(this.newDate(s).getUTCDay());
  get units() {
    return this.s.data.departments.filter(
      (d) =>
        this.s.hr ||
        d.id === this.s.me.department_id ||
        this.s.data.calendar.some((r) => r.department_id === d.id),
    );
  }
  get first() {
    return this.date.slice(0, 7) + "-01";
  }
  get title() {
    return this.mobile
      ? this.s.format(this.days[0]) + " – " + this.s.format(this.days[6])
      : new Date(this.date)
          .toLocaleString("uk-UA", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })
          .replace(" р.", "");
  }
  get days() {
    const start = this.mobile ? this.date : this.first;
    const offset = (new Date(start).getUTCDay() + 6) % 7;
    const last = new Date(this.first);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const length = this.mobile
      ? 7
      : Math.ceil((offset + last.getUTCDate()) / 7) * 7;
    return Array.from({ length }, (_, i) => shift(start, i - offset));
  }
  move(n: number) {
    const d = new Date(this.first);
    d.setUTCMonth(d.getUTCMonth() + n);
    this.date = this.mobile ? shift(this.date, n * 7) : iso(d);
  }
  absent = (day: string) =>
    this.s.data.calendar.filter(
      (r) =>
        (!this.department || r.department_id === +this.department) &&
        r.starts_on <= day &&
        r.ends_on >= day,
    );
  holiday = (day: string) => this.s.data.holidays.find((h) => h.date === day);
}
