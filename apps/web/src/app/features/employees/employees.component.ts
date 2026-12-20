import { Component, inject, signal } from "@angular/core";
import { RouterLink, ActivatedRoute } from "@angular/router";
import { FormsModule } from "@angular/forms";
import { DataService, Person } from "../../core/data.service";
import { IconComponent } from "../../shared/icon.component";
import { Modal } from "../../shared/modal.component";
import { Balances } from "../../shared/balances.component";
import { History } from "../../shared/history.component";
@Component({
  imports: [RouterLink, FormsModule, IconComponent, Modal, Balances, History],
  template: `
    @if (id) {
      <a class="back" routerLink="/employees"><ico name="back" />Працівники</a>
      @if (s.person(id); as p) {
        <div class="row heading">
          <h1>{{ p.full_name }}</h1>
          @if (s.me.role === "admin" || p.role !== "admin") {
            <div class="tools wrap">
              @if (p.id !== s.me.id) {
                <button class="outlined" (click)="archive = true">
                  {{ p.active ? "Деактивувати" : "Активувати" }}
                </button>
                @if (
                  p.active && (s.me.role === "admin" || p.role === "employee")
                ) {
                  <button
                    class="outlined"
                    (click)="invite(p)"
                    [disabled]="s.busy()"
                  >
                    Запросити
                  </button>
                }
              }
              <button class="primary" (click)="open(p)">
                <ico name="edit" />Редагувати
              </button>
            </div>
          }
        </div>
        <div class="card pad row">
          <div>
            <strong
              >{{ p.position }} · {{ s.department(p.department_id) }}</strong
            >
            <p>{{ p.email }} · {{ s.roles[p.role] }}</p>
          </div>
          <div>
            Працює з {{ s.format(p.hired_on) }}
            <p>
              Керівник ·
              {{
                p.manager_id
                  ? s.person(p.manager_id).full_name
                  : "Не призначено"
              }}
            </p>
          </div>
        </div>
        <balances [person]="id" /><history-list [person]="id" />
        @if (archive) {
          <modal-box title="Змінити доступ?" (close)="archive = false"
            ><p>
              {{
                p.active
                  ? "Працівник втратить доступ. Історія заявок збережеться."
                  : "Працівник знову зможе увійти."
              }}
            </p>
            <button class="primary" (click)="toggle(p)">
              Підтвердити
            </button></modal-box
          >
        }
      } @else {
        <h2>Працівника не знайдено</h2>
      }
    } @else {
      <div class="row heading">
        <h1>Працівники</h1>
        <button class="primary" (click)="open()">
          <ico name="plus" />Додати працівника
        </button>
      </div>
      <section class="card tablecard">
        <div class="row pad">
          <div class="field">
            <ico name="search" /><input
              type="search"
              placeholder="Пошук за ім’ям"
              [(ngModel)]="search"
              (ngModelChange)="page = 0"
            />
          </div>
          <select
            aria-label="Підрозділ"
            [(ngModel)]="department"
            (ngModelChange)="page = 0"
          >
            <option value="">Усі підрозділи</option>
            @for (d of s.data.departments; track d.id) {
              <option [value]="d.id">{{ d.name }}</option>
            }
          </select>
        </div>
        <table>
          <thead>
            <tr>
              <th>
                <button class="sort" (click)="reverse = !reverse">
                  Працівник <ico name="sort" [size]="14" />
                </button>
              </th>
              <th>Посада</th>
              <th>Підрозділ</th>
              <th>Роль</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (p of people.slice(page * 10, page * 10 + 10); track p.id) {
              <tr [routerLink]="['/employees', p.id]">
                <td>
                  <div class="tools">
                    <span class="avatar">{{ s.initials(p) }}</span
                    >{{ p.full_name }}
                  </div>
                </td>
                <td>{{ p.position }}</td>
                <td>{{ s.department(p.department_id) }}</td>
                <td>{{ p.active ? s.roles[p.role] : "Неактивний" }}</td>
                <td><ico name="right" /></td>
              </tr>
            }
          </tbody>
        </table>
        @if (!people.length) {
          <p class="empty">Працівників за цими умовами не знайдено.</p>
        }
        <footer class="row">
          <span>Усього працівників · {{ people.length }}</span>
          <div class="tools">
            <button
              class="icon outlined"
              aria-label="Назад"
              [disabled]="!page"
              (click)="page = page - 1"
            >
              <ico name="left" /></button
            >{{ page + 1
            }}<button
              class="icon outlined"
              aria-label="Вперед"
              [disabled]="(page + 1) * 10 >= people.length"
              (click)="page = page + 1"
            >
              <ico name="right" />
            </button>
          </div>
        </footer>
      </section>
    }
    @if (draft(); as p) {
      <modal-box
        [title]="p.id ? 'Дані працівника' : 'Новий працівник'"
        (close)="draft.set(null)"
      >
        <form class="stack" #f="ngForm" (ngSubmit)="save(p)">
          <label
            >Ім’я та прізвище<input
              name="name"
              required
              maxlength="100"
              [(ngModel)]="p.full_name"
          /></label>
          <label
            >Робоча пошта<input
              name="email"
              type="email"
              required
              email
              [readonly]="!!p.id"
              [(ngModel)]="p.email"
          /></label>
          <label
            >Посада<input
              name="position"
              required
              maxlength="100"
              [(ngModel)]="p.position"
          /></label>
          <div class="pair">
            <label
              >Підрозділ<select
                required
                name="department"
                [(ngModel)]="p.department_id"
              >
                @for (d of s.data.departments; track d.id) {
                  <option [ngValue]="d.id">{{ d.name }}</option>
                }
              </select></label
            >
            <label
              >Дата прийняття<input
                type="date"
                required
                name="hired"
                [(ngModel)]="p.hired_on"
            /></label>
          </div>
          <label
            >Керівник<select name="manager" [(ngModel)]="p.manager_id">
              <option [ngValue]="null">Не призначено</option>
              @for (m of s.data.employees; track m.id) {
                @if (m.active && m.id !== p.id && m.role !== "employee") {
                  <option [ngValue]="m.id">{{ m.full_name }}</option>
                }
              }
            </select></label
          >
          @if (s.me.role === "admin" && p.id !== s.me.id) {
            <label
              >Роль<select name="role" [(ngModel)]="p.role">
                @for (r of roles; track r) {
                  <option [value]="r">{{ s.roles[r] }}</option>
                }
              </select></label
            >
          }
          <button class="primary" [disabled]="!f.valid || s.busy()">
            {{ p.id ? "Зберегти" : "Створити запрошення" }}
          </button>
        </form>
      </modal-box>
    }
    @if (url()) {
      <modal-box title="Запрошення готове" (close)="url.set('')"
        ><p>
          Передайте це одноразове посилання працівнику. Воно діє 24 години.
        </p>
        <input readonly [value]="url()" (focus)="select($event)" /><button
          class="primary"
          (click)="copy()"
        >
          Копіювати посилання
        </button></modal-box
      >
    }
  `,
})
export class Employees {
  s = inject(DataService);
  id = Number(inject(ActivatedRoute).snapshot.paramMap.get("id"));
  roles = Object.keys(this.s.roles) as Person["role"][];
  draft = signal<Partial<Person> | null>(null);
  url = signal("");
  search = "";
  department = "";
  page = 0;
  archive = false;
  reverse = false;
  get people() {
    const rows = this.s.data.employees.filter(
      (p) =>
        p.full_name.toLowerCase().includes(this.search.toLowerCase()) &&
        (!this.department || +this.department === p.department_id),
    );
    return this.reverse ? rows.reverse() : rows;
  }
  open(p?: Person) {
    this.draft.set(
      p
        ? { ...p }
        : {
            role: "employee",
            hired_on: this.s.data.today,
            manager_id: null,
            department_id: this.s.me.department_id,
          },
    );
  }
  async toggle(p: Person) {
    await this.s.save(
      "archive",
      { id: p.id, active: !p.active },
      "Доступ оновлено",
    );
    this.archive = false;
    this.draft.set(null);
  }
  async invite(p: Person) {
    this.show(await this.s.save("invite", { id: p.id }));
  }
  async save(p: Partial<Person>) {
    this.show(await this.s.save("employee", p));
  }
  show(r: any) {
    if (!r) return;
    this.draft.set(null);
    if (r.url) this.url.set(r.url);
    else this.s.toast(r.sent ? "Запрошення надіслано" : "Дані збережено");
  }
  select(e: Event) {
    (e.target as HTMLInputElement).select();
  }
  async copy() {
    try {
      await navigator.clipboard.writeText(this.url());
      this.s.toast("Посилання скопійовано");
    } catch {
      this.s.toast("Виділіть і скопіюйте посилання вручну");
    }
  }
}
