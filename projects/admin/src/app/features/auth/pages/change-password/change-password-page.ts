import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { toApiError } from '@bepthaymao/core';
import { HlmButton, HlmInput } from '@bepthaymao/ui';
import { finalize } from 'rxjs';
import { AuthSessionService } from '../../data-access/auth-session.service';

type Field = 'currentPassword' | 'newPassword' | 'confirmPassword';

/** Lỗi chéo trường: mật khẩu mới phải khác mật khẩu cũ và khớp ô nhập lại. */
function passwordRules(group: AbstractControl): ValidationErrors | null {
  const { currentPassword, newPassword, confirmPassword } = (
    group as FormGroup
  ).getRawValue() as Record<Field, string>;
  if (newPassword !== '' && newPassword === currentPassword) return { same: true };
  if (confirmPassword !== '' && confirmPassword !== newPassword) return { mismatch: true };
  return null;
}

const required = (control: AbstractControl) => Validators.required(control);

const REQUIRED_MESSAGE: Record<Field, string> = {
  currentPassword: 'Nhập mật khẩu hiện tại.',
  newPassword: 'Nhập mật khẩu mới.',
  confirmPassword: 'Nhập lại mật khẩu mới.',
};

@Component({
  selector: 'adm-change-password-page',
  imports: [ReactiveFormsModule, HlmButton, HlmInput],
  templateUrl: './change-password-page.html',
  styleUrls: ['../../../shop-admin/pages/shop-admin.css', './change-password-page.css'],
})
export class ChangePasswordPage {
  private readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly submitting = signal(false);
  readonly visible = signal(false);
  readonly formError = signal<string | null>(null);
  readonly currentError = signal<string | null>(null);
  readonly form = new FormGroup(
    {
      currentPassword: new FormControl('', { nonNullable: true, validators: [required] }),
      newPassword: new FormControl('', {
        nonNullable: true,
        validators: [required, Validators.minLength(10), Validators.maxLength(128)],
      }),
      confirmPassword: new FormControl('', { nonNullable: true, validators: [required] }),
    },
    { validators: [passwordRules] },
  );
  /** Mọi thay đổi của form (giá trị, chạm, lỗi chéo trường) đều vẽ lại thông báo lỗi. */
  private readonly formEvent = toSignal(this.form.events);

  submit(): void {
    if (this.submitting()) return;
    this.currentError.set(null);
    this.formError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { currentPassword, newPassword } = this.form.getRawValue();
    this.submitting.set(true);
    this.auth
      .changePassword(currentPassword, newPassword)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.submitting.set(false);
        }),
      )
      .subscribe({
        next: () => {
          void this.router.navigate(['/login'], {
            queryParams: { reason: 'password-changed' },
            replaceUrl: true,
          });
        },
        error: (error: unknown) => {
          this.handleError(error);
        },
      });
  }

  /** Thông báo lỗi phía client của một ô, hoặc null khi ô hợp lệ hoặc chưa chạm. */
  errorFor(field: Field): string | null {
    this.formEvent();
    const control = this.form.controls[field];
    if (field === 'currentPassword' && this.currentError()) return this.currentError();
    if (!control.touched) return null;
    if (control.hasError('required')) return REQUIRED_MESSAGE[field];
    if (field === 'newPassword') return this.newPasswordError();
    return field === 'confirmPassword' && this.form.hasError('mismatch')
      ? 'Mật khẩu nhập lại không khớp.'
      : null;
  }

  private newPasswordError(): string | null {
    if (this.form.controls.newPassword.invalid) return 'Mật khẩu mới phải từ 10 đến 128 ký tự.';
    return this.form.hasError('same') ? 'Mật khẩu mới phải khác mật khẩu hiện tại.' : null;
  }

  private handleError(error: unknown): void {
    const problem = toApiError(error);
    const current = problem.errors?.['currentPassword']?.[0];
    if (current) {
      this.currentError.set(current);
      this.form.controls.currentPassword.reset();
      return;
    }
    const first = Object.values(problem.errors ?? {})
      .flat()
      .at(0);
    this.formError.set(
      problem.status === 429
        ? 'Bạn đã thử quá nhiều lần. Hãy thử lại sau ít phút.'
        : (first ?? 'Không đổi được mật khẩu lúc này. Hãy thử lại.'),
    );
  }
}
