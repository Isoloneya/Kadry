import { Component, inject, signal } from "@angular/core";
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
  NavigationEnd,
} from "@angular/router";
import { FormsModule } from "@angular/forms";
import { DataService } from "./core/data.service";
import { IconComponent } from "./shared/icon.component";
import { Modal } from "./shared/modal.component";
@Component({
  selector: "app-root",
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    IconComponent,
    Modal,
    FormsModule,
  ],
  template: ` @if (s.offline()) {
      <div class="offline">Немає зв’язку з мережею. Зміни не надсилаються.</div>
    }
    @if (s.message()) {
      <div class="toast" role="status" (click)="s.message.set('')">
        {{ s.message() }}
      </div>
    }
    @if (s.state() && !login()) {
      <aside [class.open]="panel === 'menu'">
        <a class="brand" routerLink="/requests"
          ><img src="/mark.svg" alt="" />Kadry</a
        >
        <nav>
          @for (l of links; track l[0]) {
            @if (l[0] === "employees" && s.hr) {
              <small>Управління</small>
            }
            @if (
              !l[2] || s.hr || (l[2] === "manager" && s.me.role === "manager")
            ) {
              <a
                [routerLink]="
                  '/' + (l[0] === 'admin' ? 'admin/holidays' : l[0])
                "
                routerLinkActive="active"
                (click)="panel = ''"
                ><ico [name]="l[0]" [size]="21" />{{ l[1] }}
                @if (l[0] === "approvals" && s.inbox.length) {
                  <b class="count">{{ s.inbox.length }}</b>
                }
              </a>
            }
          }
          @if (s.hr) {
            <button
              class="more"
              (click)="panel = panel === 'menu' ? '' : 'menu'"
            >
              <ico name="menu" />Ще
            </button>
          }
        </nav>
        <div class="sideart"></div>
      </aside>
      <header class="top">
        <div class="today"><ico name="calendar" />{{ today() }}</div>
        <a class="brand mobile" routerLink="/requests"
          ><img src="/mark.svg" alt="" />Kadry</a
        >
        <div class="tools">
          <button class="icon bell" aria-label="Сповіщення" (click)="notify()">
            <ico name="bell" [size]="22" />
            @if (s.unread) {
              <i></i>
            }
          </button>
          <button class="profile" (click)="panel = 'profile'">
            <span class="avatar">{{ s.initials(s.me) }}</span
            ><span
              >{{ s.me.full_name }}<small>{{ s.roles[s.me.role] }}</small></span
            ><ico name="down" [size]="16" />
          </button>
        </div>
      </header>
      @if (panel) {
        <div class="cover" (click)="panel = ''"></div>
      }
      @if (panel === "profile") {
        <div class="popover">
          <strong>{{ s.me.full_name }}</strong
          ><button class="plain" (click)="panel = 'password'">
            <ico name="lock" />Змінити пароль</button
          ><button class="plain" (click)="logout()">
            <ico name="logout" />Вийти
          </button>
        </div>
      }
      @if (panel === "notifications") {
        <div class="popover">
          <h3>Сповіщення</h3>
          @for (n of s.data.notifications; track n.id) {
            <p>{{ n.body }}</p>
          } @empty {
            <p>Нових сповіщень поки немає.</p>
          }
        </div>
      }
      @if (panel === "password") {
        <modal-box title="Зміна пароля" (close)="panel = ''"
          ><form class="stack" (ngSubmit)="password()" #f="ngForm">
            <label
              >Поточний пароль<input
                type="password"
                [(ngModel)]="current"
                name="current"
                required
                autocomplete="current-password" /></label
            ><label
              >Новий пароль, від 10 символів<input
                type="password"
                minlength="10"
                required
                name="next"
                autocomplete="new-password"
                [(ngModel)]="next" /></label
            ><button class="primary" [disabled]="!f.valid || s.busy()">
              Зберегти
            </button>
          </form></modal-box
        >
      }
    }
    <main [class.workspace]="s.state() && !login()"><router-outlet /></main>`,
})
export class App {
  s = inject(DataService);
  router = inject(Router);
  login = signal(location.pathname === "/login");
  panel = "";
  current = "";
  next = "";
  links = [
    ["requests", "Мої заявки"],
    ["calendar", "Календар"],
    ["approvals", "Погодження", "manager"],
    ["employees", "Працівники", "hr"],
    ["reports", "Звіти", "hr"],
    ["admin", "Довідники", "hr"],
  ];
  today = () =>
    new Date(this.s.data.today)
      .toLocaleDateString("uk-UA", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
      .replace(" р.", "")
      .replace(/^./, (x) => x.toUpperCase());
  constructor() {
    this.router.events.subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.panel = "";
        this.login.set(e.urlAfterRedirects.startsWith("/login"));
        window.scrollTo(0, 0);
      }
    });
    window.addEventListener("focus", () => {
      if (
        this.s.state() &&
        !this.s.busy() &&
        !this.login() &&
        !this.s.offline()
      )
        void this.s.load();
    });
  }
  async notify() {
    this.panel = "notifications";
    if (this.s.unread) await this.s.save("read");
  }
  async password() {
    if (
      await this.s.save(
        "password",
        { current: this.current, password: this.next },
        "Пароль змінено",
        false,
      )
    ) {
      this.current = this.next = this.panel = "";
    }
  }
  async logout() {
    if (await this.s.save("logout", {}, "", false)) {
      await this.router.navigateByUrl("/login");
      this.s.state.set(null);
    }
  }
}
