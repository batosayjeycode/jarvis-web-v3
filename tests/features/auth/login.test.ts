import { flushPromises, mount } from '@vue/test-utils';
import LoginPage from '@/features/auth/views/LoginPage.vue';

describe('login page', () => {
  it('submits the typed username and password once, busy while the login runs', async () => {
    let finish: (ok: boolean) => void = () => undefined;
    const onLogin = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const wrapper = mount(LoginPage, { props: { onLogin }, attachTo: document.body });

    const user = wrapper.find('input[name="username"]');
    const pass = wrapper.find('input[name="password"]');
    expect(user.attributes('autocomplete')).toBe('username');
    expect(pass.attributes('autocomplete')).toBe('current-password');
    expect(pass.attributes('type')).toBe('password');

    await user.setValue('user@example.test');
    await pass.setValue('fixture-password');
    await wrapper.find('form').trigger('submit');

    expect(onLogin).toHaveBeenCalledWith('user@example.test', 'fixture-password');
    const submit = wrapper.find('button[type="submit"]');
    expect(submit.attributes('aria-busy')).toBe('true');
    await submit.trigger('click');
    expect(onLogin).toHaveBeenCalledTimes(1);

    finish(false);
    await flushPromises();
    expect(submit.attributes('aria-busy')).toBeUndefined();
    wrapper.unmount();
  });

  it('has one page heading, labelled fields, and the password can be revealed', async () => {
    const wrapper = mount(LoginPage, { props: { onLogin: vi.fn(() => Promise.resolve(true)) } });
    expect(wrapper.findAll('h1').map((h) => h.text())).toEqual(['Welcome back']);
    expect(wrapper.findAll('label').map((l) => l.text())).toEqual(['Email / Username', 'Password']);
    await wrapper.find('.ui-input__reveal').trigger('click');
    expect(wrapper.find('input[name="password"]').attributes('type')).toBe('text');
  });

  it('the photo is optional: shown once loaded, removed if it fails', async () => {
    const wrapper = mount(LoginPage, { props: { onLogin: vi.fn(() => Promise.resolve(true)) } });
    const photo = wrapper.find('.jv-login__photo');
    expect(photo.classes()).not.toContain('is-shown');
    await photo.trigger('load');
    expect(wrapper.find('.jv-login__photo').classes()).toContain('is-shown');
    await wrapper.find('.jv-login__photo').trigger('error');
    expect(wrapper.find('.jv-login__photo').exists()).toBe(false);
  });
});
