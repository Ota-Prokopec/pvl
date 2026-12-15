/**
 * @vitest-environment happy-dom
 */
// A real `useForm` form built with `pvlResolver`, rendered and submitted the
// way a user would, against the Interpreted Schema and its Compiled Schema:
// the translated factory and Modifier messages it shows after an invalid
// submit, and the data `handleSubmit` receives after a valid one.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { InferOutput } from '@pcvl/schema';
import type { ReactElement } from 'react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as compiledForms from '../.pvl/schemas/forms.js';
import { pvlResolver } from '../src/index.js';
import * as interpretedForms from './schemas/forms.js';

type Profile = InferOutput<typeof interpretedForms.profile>;

type ProfileFormProps = {
  schema: typeof interpretedForms.profile | typeof compiledForms.profile;
  onValid: (data: Profile) => void;
};

/** A profile form that shows each field error as `<IssueCode>: <message>`. */
const ProfileForm = ({ schema, onValid }: ProfileFormProps): ReactElement => {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: pvlResolver(schema) });

  return (
    <form onSubmit={handleSubmit(onValid)}>
      <label>
        Name
        <input {...register('name')} />
      </label>
      {errors.name && <p>{`${errors.name.type}: ${errors.name.message}`}</p>}
      <label>
        Role
        <select {...register('role')}>
          <option value="">Choose a role</option>
          <option value="ADMIN">Admin</option>
          <option value="USER">User</option>
        </select>
      </label>
      {errors.role && <p>{`${errors.role.type}: ${errors.role.message}`}</p>}
      <button type="submit">Save</button>
    </form>
  );
};

afterEach(cleanup);

describe.each([
  { schemaKind: 'Interpreted Schema', forms: interpretedForms },
  { schemaKind: 'Compiled Schema', forms: compiledForms },
])('a useForm form validated by pvlResolver with an $schemaKind', ({ forms }) => {
  it("shows each invalid field's translated message with its IssueCode, and submits nothing", async () => {
    const onValid = vi.fn();
    render(<ProfileForm schema={forms.profile} onValid={onValid} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Al' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('TOO_SMALL: Jméno je příliš krátké')).toBeDefined();
    expect(screen.getByText('INVALID_VALUE: Vyberte roli')).toBeDefined();
    expect(onValid).not.toHaveBeenCalled();
  });

  it("submits the Schema's Output once every field is valid", async () => {
    const onValid = vi.fn();
    render(<ProfileForm schema={forms.profile} onValid={onValid} />);

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Ada  ' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => {
      expect(onValid).toHaveBeenCalledWith({ name: 'Ada', role: 'ADMIN' }, expect.anything());
    });
  });
});
