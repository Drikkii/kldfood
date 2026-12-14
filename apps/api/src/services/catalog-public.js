/**
 * Публичный ответ API — без id кассы iiko (фронт витрины их не использует).
 * @param {object} product
 */
export function toPublicProduct(product) {
  const { iikoProductId: _iiko, variantGroups, modifierGroups, ...rest } = product;
  return {
    ...rest,
    variantGroups: variantGroups?.map((g) => ({
      id: g.id,
      name: g.name,
      kind: g.kind,
      required: g.required,
      options: g.options.map((o) => {
        const { iikoSizeId: _size, iikoProductId: _product, stopped, ...opt } = o;
        return { ...opt, stopped: stopped ?? false };
      }),
    })),
    modifierGroups: modifierGroups?.map((g) => ({
      id: g.id,
      name: g.name,
      minPick: g.minPick ?? 0,
      maxPick: g.maxPick,
      modifiers: g.modifiers.map((m) => {
        const { iikoProductId: _iiko, stopped, ...mod } = m;
        return { ...mod, stopped: stopped ?? false };
      }),
    })),
  };
}
