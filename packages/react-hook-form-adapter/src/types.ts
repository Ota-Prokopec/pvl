// The types of `pvlResolver`'s public API.

/**
 * What `pvlResolver(schema, options)` takes beside the Schema.
 *
 * ```ts
 * pvlResolver(signup);                // handleSubmit receives the Schema's Output
 * pvlResolver(signup, { raw: true }); // handleSubmit receives the values as entered, typed as the Input
 * ```
 */
export type PvlResolverOptions<Raw extends boolean = boolean> = {
  /**
   * Whether a valid form submits the values as entered instead of the
   * Schema's `Output`. `false` by default.
   */
  raw?: Raw;
};
