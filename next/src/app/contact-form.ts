import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';

const FORM_ID = 2142;
const ENDPOINT =
  `https://www.krescentcarasso.com/wp-json/contact-form-7/v1/contact-forms/${FORM_ID}/feedback`;

@Component({
  selector: 'theme-contact-form',
  imports: [FormsModule],
  templateUrl: './contact-form.html',
  styleUrl: './contact-form.css',
})
export class ContactFormComponent {
  private http = inject(HttpClient);

  model = { 'your-name': '', 'your-email': '', 'your-subject': '', 'your-message': '' };
  sending = signal(false);
  message = signal('');
  sent = signal(false);

  submit() {
    this.sending.set(true);
    this.message.set('');

    const body = new FormData();
    Object.entries(this.model).forEach(([k, v]) => body.append(k, v));
    // Contact Form 7 expects its own bookkeeping fields alongside the answers.
    body.append('_wpcf7', String(FORM_ID));
    body.append('_wpcf7_version', '5.0');
    body.append('_wpcf7_locale', 'en_US');
    body.append('_wpcf7_unit_tag', `wpcf7-f${FORM_ID}-o1`);

    this.http.post<{ status: string; message: string }>(ENDPOINT, body).subscribe({
      next: res => {
        this.sending.set(false);
        this.sent.set(res.status === 'mail_sent');
        this.message.set(res.message);
      },
      error: () => {
        this.sending.set(false);
        this.message.set('Sorry, that did not send. Please email krescent directly.');
      },
    });
  }
}
