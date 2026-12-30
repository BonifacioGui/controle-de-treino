export function sharedPlan(plan) {
  return Object.fromEntries(
    Object.entries(plan).map(([day, workout]) => [
      day,
      {
        title: workout.title,
        exercises: workout.exercises.map(({ name, sets, loadMode, barWeight }) => ({
          name,
          sets,
          loadMode,
          barWeight,
        })),
      },
    ]),
  );
}
