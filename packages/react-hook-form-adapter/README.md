# @pcvl/react-hook-form-adapter

A [React Hook Form](https://react-hook-form.com) resolver for [`@pcvl/schema`](https://www.npmjs.com/package/@pcvl/schema) Schemas, interpreted or compiled.

## Install

```sh
npm install @pcvl/react-hook-form-adapter@next @pcvl/schema@next react-hook-form
```

## Example

```ts
import { pvl } from '@pcvl/schema';
import { pvlResolver } from '@pcvl/react-hook-form-adapter';
import { useForm } from 'react-hook-form';

const signup = pvl.object({
  name: pvl.string().min(3, { message: 'Name is too short' }),
});

const form = useForm({ resolver: pvlResolver(signup) });
```

The form's field values are typed from the Schema's `Input` and `handleSubmit`'s data from its `Output`. Each field's error is the first Issue reported for it, with the Issue's code as `type`: `{ type: 'TOO_SMALL', message: 'Name is too short' }`.

## Links

- Documentation: [pvl-docs.vercel.app](https://pvl-docs.vercel.app)
- Wiki: [github.com/Ota-Prokopec/pvl/wiki](https://github.com/Ota-Prokopec/pvl/wiki)
