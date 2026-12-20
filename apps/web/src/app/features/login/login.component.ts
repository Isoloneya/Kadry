import { Component, inject, signal } from "@angular/core";
import { ActivatedRoute, Router } from "@angular/router";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";
import { DataService } from "../../core/data.service";
import { IconComponent } from "../../shared/icon.component";
@Component({
  imports: [ReactiveFormsModule, IconComponent],
  template: ` <div class="login">
    <section>
      <a class="brand" href="/login"><img src="/mark.svg" alt="" />Kadry</a>
      <form [formGroup]="form" (ngSubmit)="submit()" class="stack">
        <div>
          <h1>
            {{
              mode() === "login"
                ? "Вхід у Kadry"
                : mode() === "reset"
                  ? "Відновлення пароля"
                  : "Створіть пароль"
            }}
          </h1>
          <p>
            {{
              mode() === "login"
                ? "Увійдіть, щоб керувати відпустками та заявками."
                : mode() === "reset"
                  ? "Надішлемо посилання на вашу робочу пошту."
                  : "Використайте щонайменше 10 символів."
            }}
          </p>
        </div>
        @if (mode() !== "setup") {
          <label
            >Робоча пошта
            <div class="field">
              <ico name="mail" /><input
                type="email"
                formControlName="email"
                placeholder="Електронна адреса"
                autocomplete="username"
              /></div
          ></label>
        }
        @if (mode() !== "reset") {
          <label
            >Пароль
            <div class="field">
              <ico name="lock" /><input
                [type]="show ? 'text' : 'password'"
                formControlName="password"
                placeholder="Введіть пароль"
                [attr.autocomplete]="
                  mode() === 'login' ? 'current-password' : 'new-password'
                "
              /><button
                type="button"
                class="icon"
                (click)="show = !show"
                aria-label="Показати або приховати пароль"
              >
                <ico [name]="show ? 'hide' : 'eye'" />
              </button></div
          ></label>
        }
        <button
          class="primary"
          [disabled]="
            s.busy() ||
            s.offline() ||
            (mode() !== 'setup' && form.controls.email.invalid) ||
            (mode() !== 'reset' && form.controls.password.invalid) ||
            (mode() === 'setup' && form.value.password!.length < 10)
          "
        >
          {{
            mode() === "login"
              ? "Увійти"
              : mode() === "reset"
                ? "Надіслати посилання"
                : "Зберегти пароль"
          }}<ico name="arrow" />
        </button>
        <button
          type="button"
          class="plain"
          (click)="mode.set(mode() === 'login' ? 'reset' : 'login')"
        >
          {{ mode() === "login" ? "Забули пароль?" : "Повернутися до входу" }}
        </button>
      </form>
      <p>Для першого входу отримайте запрошення від HR.</p>
    </section>
    <div class="hero">
      <h2>Час для роботи.<br />Час для себе.</h2>
    </div>
  </div>`,
})
export class Login {
  s = inject(DataService);
  router = inject(Router);
  route = inject(ActivatedRoute);
  token = new URLSearchParams(this.route.snapshot.fragment || "").get("setup");
  mode = signal(this.token ? "setup" : "login");
  show = false;
  form = inject(FormBuilder).nonNullable.group({
    email: ["", [Validators.required, Validators.email]],
    password: ["", Validators.required],
  });
  async submit() {
    const mode = this.mode();
    const result = await this.s.save(
      mode,
      { ...this.form.value, token: this.token },
      "",
      false,
    );
    if (!result) return;
    if (mode === "login") {
      if (await this.s.load()) {
        const target = this.route.snapshot.queryParamMap.get("returnUrl") || "";
        await this.router.navigateByUrl(
          /^\/(requests|approvals|calendar|employees|reports|admin)(\/|$)/.test(
            target,
          )
            ? target
            : "/requests",
        );
      }
    } else {
      this.s.toast(
        mode === "reset"
          ? "Якщо обліковий запис існує, перевірте пошту."
          : "Пароль збережено. Увійдіть у Kadry.",
      );
      this.mode.set("login");
      this.form.controls.password.reset();
      await this.router.navigateByUrl("/login", { replaceUrl: true });
    }
  }
}
