package app.keel.profile;

import app.keel.shared.AccountId;
import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** The profile table (K-205): one row per account, replaced whole. */
@Repository
class ProfileStore {

    private final JdbcClient jdbc;
    private final Clock clock;

    ProfileStore(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** The whole profile; empty too for an account that has only the basics (ADR-287 Ek 1). */
    Optional<ProfileController.Profile> find(AccountId account) {
        return jdbc.sql("select * from profile.profile where account_id = :account and height_cm is not null").param("account", account.value())
                .query((row, n) -> read(row)).optional();
    }

    /** What is kept without the health answers: of a whole profile, or all there is. */
    Optional<ProfileController.ProfileBasics> basics(AccountId account) {
        return jdbc.sql("select * from profile.profile where account_id = :account").param("account", account.value())
                .query((row, n) -> new ProfileController.ProfileBasics(Goal.valueOf(row.getString("goal")),
                        optionalEnum(Experience.class, row.getString("experience")),
                        ProfileController.ProgramChoice.valueOf(row.getString("program_choice")), schedule(row),
                        ProfileController.Units.valueOf(row.getString("units")))).optional();
    }

    /**
     * The basics saved. The rest of a profile that is there stays as it is: sex, height, birth year, activity and the budget note
     * are not in the basics, so a save of them neither writes nor clears one.
     */
    void saveBasics(AccountId account, ProfileController.ProfileBasics basics) {
        ProfileController.Schedule schedule = basics.schedule();
        jdbc.sql("""
                insert into profile.profile (account_id, goal, experience, program_choice, units, training_days, usual_training_time,
                    sessions_last_month, check_in_day, time_zone, updated_at, training_days_since, onboarded_at)
                values (:account, :goal, :experience, :program, :units, :days, :time, :sessions, :checkIn, :zone, :now, :now, :now)
                on conflict (account_id) do update set goal = excluded.goal, experience = excluded.experience,
                    program_choice = excluded.program_choice, units = excluded.units, training_days = excluded.training_days,
                    usual_training_time = excluded.usual_training_time, sessions_last_month = excluded.sessions_last_month,
                    check_in_day = excluded.check_in_day, time_zone = excluded.time_zone, updated_at = excluded.updated_at,
                    training_days_since = case
                        when array(select unnest(profile.training_days) order by 1) = array(select unnest(excluded.training_days) order by 1)
                        then profile.training_days_since else excluded.training_days_since end""")
                .param("account", account.value()).param("goal", basics.goal().name())
                .param("experience", basics.experience() == null ? null : basics.experience().name())
                .param("program", basics.programChoice().name()).param("units", basics.units().name())
                .param("days", schedule.trainingDays().stream().map(Enum::name).toArray(String[]::new))
                .param("time", schedule.usualTrainingTime())
                .param("sessions", schedule.sessionsLastMonth() == null ? null : schedule.sessionsLastMonth().name())
                .param("checkIn", schedule.checkInDay().name()).param("zone", schedule.timeZone())
                .param("now", clock.instant().atOffset(ZoneOffset.UTC)).update();
    }

    /** Locks the row of an account that has the health answers, until the transaction ends. False without them: there is nothing to clear. */
    boolean lockBody(AccountId account) {
        return jdbc.sql("select 1 from profile.profile where account_id = :account and height_cm is not null for update")
                .param("account", account.value()).query(Integer.class).optional().isPresent();
    }

    /** The health answers cleared, the basics as they are (V85: sex, height and birth year are there together or not at all). */
    void clearBody(AccountId account) {
        jdbc.sql("update profile.profile set sex = null, height_cm = null, birth_year = null, activity_level = null where account_id = :account")
                .param("account", account.value()).update();
    }

    /**
     * When the training days were last set: a save with the same days, in any order (the units switched, the height
     * corrected), keeps it (K-512 review).
     */
    Optional<Instant> trainingDaysSince(AccountId account) {
        return jdbc.sql("select training_days_since from profile.profile where account_id = :account").param("account", account.value())
                .query((row, n) -> row.getObject("training_days_since", OffsetDateTime.class).toInstant()).optional();
    }

    /**
     * The training days set to these, the rest of the profile as it is (the program is where the days are made, ADR-090 Ek 1):
     * {@code training_days_since} moves only when the days differ, as a save of the whole profile does. False without a profile.
     */
    boolean setTrainingDays(AccountId account, List<DayOfWeek> days) {
        Optional<ProfileController.ProfileBasics> profile = basics(account);
        if (profile.isEmpty()) {
            return false;
        }
        if (new java.util.HashSet<>(profile.get().schedule().trainingDays()).equals(new java.util.HashSet<>(days))) {
            return true;
        }
        return jdbc.sql("""
                update profile.profile set training_days = :days, updated_at = :now, training_days_since = :now
                where account_id = :account""")
                .param("days", days.stream().sorted().map(Enum::name).toArray(String[]::new))
                .param("now", clock.instant().atOffset(ZoneOffset.UTC)).param("account", account.value()).update() == 1;
    }

    /** When onboarding finished: the first save, which a later one never moves (K-990); none for a profile saved before it was kept. */
    Optional<Instant> onboardedAt(AccountId account) {
        return jdbc.sql("select onboarded_at from profile.profile where account_id = :account").param("account", account.value())
                .query((row, n) -> Optional.ofNullable(row.getObject("onboarded_at", OffsetDateTime.class)).map(OffsetDateTime::toInstant))
                .optional().flatMap(at -> at);
    }

    /** When the plan was first shown (K-993); none until the app says so. */
    Optional<Instant> planSeenAt(AccountId account) {
        return jdbc.sql("select plan_seen_at from profile.profile where account_id = :account").param("account", account.value())
                .query((row, n) -> Optional.ofNullable(row.getObject("plan_seen_at", OffsetDateTime.class)).map(OffsetDateTime::toInstant))
                .optional().flatMap(at -> at);
    }

    /** The goal changed on its own (K-1340, ADR-140: with the plan's direction, in one transaction). False without a profile. */
    boolean setGoal(AccountId account, Goal goal) {
        return jdbc.sql("update profile.profile set goal = :goal, updated_at = :now where account_id = :account")
                .param("goal", goal.name()).param("now", clock.instant().atOffset(ZoneOffset.UTC)).param("account", account.value()).update() == 1;
    }

    /** The plan shown now, the first time only (K-993): kept as it was when sent again. False without a profile. */
    boolean planSeen(AccountId account) {
        return jdbc.sql("update profile.profile set plan_seen_at = coalesce(plan_seen_at, :now) where account_id = :account")
                .param("now", clock.instant().atOffset(ZoneOffset.UTC)).param("account", account.value()).update() == 1;
    }

    /**
     * The whole profile; the first whole save is when onboarding finished (onboarded_at): set on insert, and when the health answers
     * complete the basics. The first week and the first call count from it, and before it there was no plan to follow.
     */
    void save(AccountId account, ProfileController.Profile profile) {
        ProfileController.Schedule schedule = profile.schedule();
        ProfileController.Food food = profile.food();
        jdbc.sql("""
                insert into profile.profile (account_id, goal, sex, height_cm, birth_year, activity_level, experience, program_choice, units,
                    training_days, usual_training_time, sessions_last_month, check_in_day, time_zone, budget_note, updated_at,
                    training_days_since, onboarded_at)
                values (:account, :goal, :sex, :height, :born, :activity, :experience, :program, :units, :days, :time, :sessions, :checkIn, :zone,
                    :budget, :now, :now, :now)
                on conflict (account_id) do update set goal = excluded.goal, sex = excluded.sex, height_cm = excluded.height_cm,
                    birth_year = excluded.birth_year, activity_level = excluded.activity_level, experience = excluded.experience,
                    program_choice = excluded.program_choice,
                    units = excluded.units, training_days = excluded.training_days, usual_training_time = excluded.usual_training_time,
                    sessions_last_month = excluded.sessions_last_month, check_in_day = excluded.check_in_day,
                    time_zone = excluded.time_zone, budget_note = excluded.budget_note,
                    updated_at = excluded.updated_at,
                    onboarded_at = case when profile.height_cm is null then excluded.onboarded_at else profile.onboarded_at end,
                    training_days_since = case
                        when array(select unnest(profile.training_days) order by 1) = array(select unnest(excluded.training_days) order by 1)
                        then profile.training_days_since else excluded.training_days_since end""")
                .param("account", account.value()).param("goal", profile.goal().name()).param("sex", profile.sex().name())
                .param("height", profile.heightCm()).param("born", profile.birthYear())
                .param("activity", profile.activityLevel() == null ? null : profile.activityLevel().name())
                .param("experience", profile.experience() == null ? null : profile.experience().name())
                .param("program", profile.programChoice().name()).param("units", profile.units().name())
                .param("days", schedule.trainingDays().stream().map(Enum::name).toArray(String[]::new))
                .param("time", schedule.usualTrainingTime())
                .param("sessions", schedule.sessionsLastMonth() == null ? null : schedule.sessionsLastMonth().name())
                .param("checkIn", schedule.checkInDay().name()).param("zone", schedule.timeZone())
                .param("budget", food == null ? null : food.budgetNote())
                .param("now", clock.instant().atOffset(ZoneOffset.UTC)).update();
    }

    private static ProfileController.Profile read(ResultSet row) throws SQLException {
        String budget = row.getString("budget_note");
        return new ProfileController.Profile(Goal.valueOf(row.getString("goal")), Sex.valueOf(row.getString("sex")),
                row.getInt("height_cm"), row.getInt("birth_year"), optionalEnum(Activity.class, row.getString("activity_level")),
                optionalEnum(Experience.class, row.getString("experience")),
                ProfileController.ProgramChoice.valueOf(row.getString("program_choice")),
                schedule(row),
                budget == null ? null : new ProfileController.Food(null, budget),
                ProfileController.Units.valueOf(row.getString("units")));
    }

    private static ProfileController.Schedule schedule(ResultSet row) throws SQLException {
        return new ProfileController.Schedule(strings(row.getArray("training_days")).stream().map(DayOfWeek::valueOf).toList(),
                row.getString("usual_training_time"), optionalEnum(ProfileController.SessionsLastMonth.class, row.getString("sessions_last_month")),
                DayOfWeek.valueOf(row.getString("check_in_day")), row.getString("time_zone"));
    }

    private static List<String> strings(Array array) throws SQLException {
        return array == null ? null : Arrays.asList((String[]) array.getArray());
    }

    private static <E extends Enum<E>> E optionalEnum(Class<E> type, String name) {
        return name == null ? null : Enum.valueOf(type, name);
    }
}
