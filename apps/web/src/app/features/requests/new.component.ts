import { Component, inject, ChangeDetectorRef } from "@angular/core";
import { RouterLink, Router } from "@angular/router";
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
  AbstractControl,
} from "@angular/forms";
import { timer, from, switchMap, catchError, of, map } from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  dateError,
  workingDates,
  shortage,
  conflict,
  Period,
} from "@kadry/rules";
import { DataService } from "../../core/data.service";
import { IconComponent } from "../../shared/icon.component";
@Component({
  imports: [RouterLink, ReactiveFormsModule, IconComponent],
  template: ` <a class="back" routerLink="/requests"
      ><ico name="back" />Мої заявки</a
    >
    <h1>Нова заявка</h1>
    <form class="columns" [formGroup]="form" (ngSubmit)="submit()">
      <section class="card stack pad">
        <h2>Деталі відсутності</h2>
        <label
          >Тип відсутності<select formControlName="type">
            @for (t of s.data.types; track t.id) {
              <option [ngValue]="t.id">{{ t.name }}</option>
            }
          </select></label
        >
        <div class="pair">
          <label
            >Дата початку<input type="date" formControlName="start" [min]="min"
          /></label>
          <label
            >Дата завершення<input
              type="date"
              formControlName="end"
              [min]="form.value.start || min"
          /></label>
        </div>
        @if (!s.data.types.length) {
          <div class="error">Зверніться до HR, щоб додати тип відсутності.</div>
        }
        @if (form.errors?.["message"]; as message) {
          <div role="alert" class="error">{{ message }}</div>
        }
        <label
          >Коментар
          <textarea
            formControlName="comment"
            rows="5"
            maxlength="500"
            placeholder="Додаткова інформація для керівника"
          ></textarea
          ><small>{{ form.value.comment?.length }} / 500</small></label
        >
      </section>
      <section class="card stack pad">
        <h2>Підсумок</h2>
        <div class="summary">
          <ico name="calendar" />
          <div class="amount">
            {{ days.length }} <span>{{ s.daysLabel(days.length) }}</span>
          </div>
          Робочі дні без вихідних і свят
        </div>
        @if (kind?.counts_against_balance) {
          @for (y of years; track y) {
            <div class="row">
              Доступно у {{ y }}<strong>{{ left(y) }}</strong>
            </div>
            <div class="row">
              Після подання<strong>{{ left(y) - count(y) }}</strong>
            </div>
          }
        } @else {
          <p>Без обмеження кількості днів</p>
        }
        <button
          class="primary"
          [disabled]="!form.valid || s.busy() || s.offline()"
        >
          {{ form.pending ? "Перевіряємо дати…" : "Подати заявку"
          }}<ico name="arrow" /></button
        ><a class="plain" routerLink="/requests">Скасувати</a>
      </section>
    </form>`,
})
export class NewRequest {
  s = inject(DataService);
  router = inject(Router);
  min =
    this.s.me.hired_on > this.s.data.today
      ? this.s.me.hired_on
      : this.s.data.today;
  form = inject(FormBuilder).nonNullable.group(
    {
      type: [this.s.data.types[0]?.id || 0, Validators.min(1)],
      start: ["", Validators.required],
      end: ["", Validators.required],
      comment: ["", Validators.maxLength(500)],
    },
    {
      validators: [(c: AbstractControl) => this.validate(c)],
      asyncValidators: [(c: AbstractControl) => this.check(c)],
    },
  );
  get kind() {
    return this.s.data.types.find((t) => t.id === this.form.value.type);
  }
  get days() {
    return workingDates(
      this.form.value.start!,
      this.form.value.end!,
      this.s.data.holidays.map((h) => h.date),
    );
  }
  get years() {
    return [
      ...new Set(
        (this.days.length
          ? this.days
          : [this.form.value.start || this.min]
        ).map((x) => +x.slice(0, 4)),
      ),
    ];
  }
  count(y: number) {
    return this.days.filter((x) => x.startsWith("" + y)).length;
  }
  left(y: number) {
    return this.s.balance(this.kind!, this.s.me.id, y).left;
  }
  overlap = (r: Period) => ({
    message:
      "Перетин із заявкою №" +
      r.id +
      " (" +
      this.s.format(r.starts_on) +
      " – " +
      this.s.format(r.ends_on) +
      ")",
  });
  validate(c: AbstractControl) {
    const { start, end, type } = c.value;
    if (!start || !end) return null;
    const problem = dateError(start, end, this.min);
    if (problem) return { message: problem };
    const r = conflict(this.s.mine, start, end);
    if (r) return this.overlap(r);
    const dates = workingDates(
      start,
      end,
      this.s.data.holidays.map((h) => h.date),
    );
    if (!dates.length) return { message: "У цьому періоді немає робочих днів" };
    const t = this.s.type(type);
    const error =
      t?.counts_against_balance &&
      shortage(dates, (y) => this.s.balance(t, this.s.me.id, y).left);
    return error ? { message: error } : null;
  }
  check(c: AbstractControl) {
    return timer(220).pipe(
      switchMap(() => from(this.s.call("check", c.value))),
      map((x) => (x.overlap ? this.overlap(x.overlap) : null)),
      catchError(() =>
        of({ message: "Не вдалося перевірити дати. Перевірте з’єднання." }),
      ),
    );
  }
  constructor() {
    const cd = inject(ChangeDetectorRef);
    this.form.statusChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => cd.markForCheck());
  }
  async submit() {
    if (
      this.form.valid &&
      (await this.s.save("submit", this.form.getRawValue(), "Заявку подано"))
    )
      await this.router.navigateByUrl("/requests");
  }
}
