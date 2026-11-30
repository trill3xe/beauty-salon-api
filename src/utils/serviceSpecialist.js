const SERVICE_CATEGORY_SPECIALIZATIONS = [
  {
    categories: ['барбершоп'],
    specialization: /барбер|мужской/iu,
  },
  {
    categories: ['ногтевой сервис'],
    specialization: /ногти|ногтевого сервиса|маникюр|педикюр/iu,
  },
  {
    categories: ['парикмахерский зал', 'уход'],
    specialization: /парикмахер|стилист|колорист/iu,
    excludedSpecialization: /барбер|мужской/iu,
  },
];

export function specialistCanPerformService(specialist, service) {
  const category = service.category.trim().toLocaleLowerCase('ru-RU');
  const rule = SERVICE_CATEGORY_SPECIALIZATIONS.find(({ categories }) =>
    categories.includes(category)
  );

  return Boolean(
    rule &&
      rule.specialization.test(specialist.specialization) &&
      (!rule.excludedSpecialization ||
        !rule.excludedSpecialization.test(specialist.specialization))
  );
}
