import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideRouter, Router} from '@angular/router';
import {InternalNewsCreateComponent} from './internal-news-create.component';

describe('connected news creation', () => {
  const api = '/api/internal/news';
  function setup() {
    TestBed.configureTestingModule({providers:[provideRouter([]), provideHttpClient(), provideHttpClientTesting()]});
    const navigation = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(InternalNewsCreateComponent);
    const form = fixture.componentInstance;
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(api).flush({categories:[{id:7,name:'دسته'}]});
    const draft = {title:'خبر', slug:'news', shortDescription:'خلاصه', imageAlt:'تصویر',
      imageTitle:'عنوان تصویر', keywords:'خبر', metaDescription:'توضیحات'};
    Object.assign(form.draft, draft);
    expect(form.categoryId).toBeNull();
    form.categoryId = 7;
    form.blocks[0].heading = 2;
    Object.assign(form.blocks[0].runs[0], {text:'تیتر', bold:true, italic:false});
    const file = new File([new Uint8Array([255,216,255,217])], 'sample.jpg', {type:'image/jpeg'});
    spyOn(file, 'arrayBuffer').and.resolveTo(new Uint8Array([255,216,255,217]).buffer);
    form.file = file;
    return {fixture,form,http,navigation,draft,file};
  }

  it('reads a valid in-memory JPEG through the DOM and preserves it when correcting only the address', async () => {
    const {fixture,form,http,navigation,draft} = setup();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    const jpeg = canvas.toDataURL('image/jpeg');
    expect(jpeg.startsWith('data:image/jpeg;base64,')).toBeTrue();
    const imageBase64 = jpeg.split(',')[1];
    const file = new File([Uint8Array.from(atob(imageBase64), character => character.charCodeAt(0))],
      'synthetic.jpg', {type:'image/jpeg'});
    const input = fixture.nativeElement.querySelector('input[type=file]') as HTMLInputElement;
    const labels = fixture.nativeElement.querySelectorAll('label') as NodeListOf<HTMLLabelElement>;
    const field = Array.from(labels).find(label => label.textContent?.includes('نشانی خبر'))!.querySelector('input')!;
    const htmlForm = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const files = new DataTransfer();
    files.items.add(file);
    input.files = files.files;
    input.dispatchEvent(new Event('change', {bubbles:true}));
    await fixture.whenStable();
    fixture.detectChanges();

    // Observe the actual HTTP emission so native Blob reads can finish on their own task.
    async function submit() {
      htmlForm.dispatchEvent(new Event('submit', {bubbles:true,cancelable:true}));
      for (let attempt = 0; attempt < 100; attempt++) {
        const [request] = http.match({url:api, method:'POST'});
        if (request) return request;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      throw new Error('No POST after native file read: '+form.error());
    }
    const expected = {...draft, categoryId:7, order:0, active:true,
      body:[{heading:2,runs:[{text:'تیتر',bold:true,italic:false}]}], imageBase64};
    const conflict = await submit();
    expect(conflict.request.body).toEqual(expected);
    conflict.flush({error:{code:'SLUG_CONFLICT'}},{status:409,statusText:'Conflict'});
    await fixture.whenStable();
    fixture.detectChanges();
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#news-field-error').textContent).toContain('تداخل');
    expect(input.files?.[0].name).toBe('synthetic.jpg');
    expect(form.draft).toEqual(draft);
    expect(form.categoryId).toBe(7);
    expect(form.blocks).toEqual(expected.body);
    expect(navigation).not.toHaveBeenCalled();

    field.value = 'news-corrected';
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const accepted = await submit();
    expect(accepted.request.body).toEqual({...expected,slug:'news-corrected'});
    accepted.flush({id:42},{status:201,statusText:'Created'});
    await fixture.whenStable();
    expect(navigation).toHaveBeenCalledOnceWith(['/fish24/internal/news',42]);
    http.verify();
  });

  it('retains the complete draft and file on conflict and sends only one corrected submission', async () => {
    const {form,http,navigation,draft,file} = setup();
    const first = form.save();
    await form.save();
    await new Promise(resolve => setTimeout(resolve, 0));
    const request = http.expectOne({url:api, method:'POST'});
    const payload = {...draft, categoryId:7, order:0, active:true,
      body:[{heading:2,runs:[{text:'تیتر',bold:true,italic:false}]}], imageBase64:'/9j/2Q=='};
    expect(request.request.body).toEqual(payload);
    request.flush({error:{code:'SLUG_CONFLICT'}}, {status:409,statusText:'Conflict'});
    await first;
    expect(form.fieldError()).toBe('slug');
    expect(form.file).toBe(file);
    expect(form.draft).toEqual(draft);
    expect(navigation).not.toHaveBeenCalled();
    form.draft.slug = 'different-address';
    const second = form.save();
    await new Promise(resolve => setTimeout(resolve, 0));
    const corrected = http.expectOne({url:api,method:'POST'});
    expect(corrected.request.body).toEqual({...payload,slug:'different-address'});
    corrected.flush({id:42},{status:201,statusText:'Created'});
    await second;
    expect(navigation).toHaveBeenCalledOnceWith(['/fish24/internal/news',42]);
    http.verify();
  });

  it('prevents invalid input and blocks resubmission when the server outcome is uncertain', async () => {
    const {form,http,navigation,file} = setup();
    form.categoryId = 99;
    await form.save();
    form.categoryId = 7;
    form.blocks[0].runs[0].text = '';
    await form.save();
    form.blocks[0].runs[0].text = 'متن';
    form.file = new File(['x'],'sample.png',{type:'image/png'});
    await form.save();
    http.expectNone(api);
    form.file = file;
    const pending = form.save();
    await new Promise(resolve => setTimeout(resolve, 0));
    http.expectOne(api).flush({id:42});
    await pending;
    expect(form.uncertain()).toBeTrue();
    await form.save();
    http.expectNone(api);
    expect(navigation).not.toHaveBeenCalled();
  });
});
