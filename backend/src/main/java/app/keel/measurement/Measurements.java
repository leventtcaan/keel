package app.keel.measurement;

import app.keel.engine.WaistTrend;
import app.keel.engine.WeighIn;
import app.keel.profile.ProfileFacts;
import app.keel.profile.Profiles;
import app.keel.shared.AccountId;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;

/**
 * The measurement module's API for other modules (K-206, K-212): the weight series as the engine reads it — one
 * weigh-in per local day, the day's first (H1: the morning weigh-in is the comparable one), in the user's time zone.
 */
@Service
public class Measurements {

    private final MeasurementStore store;
    private final Profiles profiles;
    private final MeasurementLimits limits;

    Measurements(MeasurementStore store, Profiles profiles, MeasurementLimits limits) {
        this.limits = limits;
        this.store = store;
        this.profiles = profiles;
    }

    /** Whether a weigh-in could be {@code kg}: the same bounds as a logged one, for a weight that is not logged (K-1582). */
    public boolean couldWeigh(BigDecimal kg) {
        return limits.weight(kg);
    }

    /** The user's time zone: the profile's, UTC until there is one. */
    ZoneId zoneOf(AccountId account) {
        return profiles.of(account).map(ProfileFacts::timeZone).orElse(ZoneOffset.UTC);
    }

    /**
     * One weigh-in per local day from {@code from} to {@code to}, both included: that day's first. What the engine and
     * the tallies read: an imported weigh-in (IMPORT) is not among them — imported history is seen, not decided on (K-615,
     * ADR-053).
     */
    public List<WeighIn> dailyWeights(AccountId account, LocalDate from, LocalDate to) {
        return daily(account, from, to, false);
    }

    /**
     * The days the engine reads with the scale's own history in one span (K-1450, ADR-053 Ek 1): an imported weigh-in counts only on a
     * day from {@code historyFrom} up to the day before {@code historyUntil}, the history a first call started its plan on; outside it,
     * as {@link #dailyWeights}. A day with both keeps its first, whatever the source.
     */
    public List<WeighIn> dailyWeightsWithHistory(AccountId account, LocalDate from, LocalDate to, LocalDate historyFrom, LocalDate historyUntil) {
        ZoneId zone = zoneOf(account);
        List<MeasurementStore.WeighIn> read = store.weighIns(account, from.atStartOfDay(zone).toInstant(), to.plusDays(1).atStartOfDay(zone).toInstant(), true)
                .stream().filter(weighIn -> {
                    if (weighIn.source() != MeasurementStore.Source.IMPORT) {
                        return true;
                    }
                    LocalDate day = weighIn.measuredAt().atZone(zone).toLocalDate();
                    return !day.isBefore(historyFrom) && day.isBefore(historyUntil);
                }).toList();
        return firstOfEachDay(read, zone);
    }

    /** The same days with the imported history too: for the trend the user sees (K-616), and the ledger that shows it (K-1452). */
    public List<WeighIn> dailyWeightsWithImported(AccountId account, LocalDate from, LocalDate to) {
        return daily(account, from, to, true);
    }

    private List<WeighIn> daily(AccountId account, LocalDate from, LocalDate to, boolean imported) {
        ZoneId zone = zoneOf(account);
        return firstOfEachDay(store.weighIns(account, from.atStartOfDay(zone).toInstant(), to.plusDays(1).atStartOfDay(zone).toInstant(), imported),
                zone);
    }

    /**
     * One weigh-in per local day, the day's first, from weigh-ins oldest first. The one rule for "a day with a weigh-in":
     * the series the engine reads, the trend the user sees and the weight summary's count (K-1018) all take their days here.
     */
    static List<WeighIn> firstOfEachDay(List<MeasurementStore.WeighIn> weighIns, ZoneId zone) {
        Map<LocalDate, WeighIn> firstOfDay = new LinkedHashMap<>();
        for (MeasurementStore.WeighIn weighIn : weighIns) {
            LocalDate day = weighIn.measuredAt().atZone(zone).toLocalDate();
            firstOfDay.putIfAbsent(day, new WeighIn(day, weighIn.kg()));
        }
        return new ArrayList<>(firstOfDay.values());
    }

    /** The last weight the user gave, however long ago (the targets' macros, K-216); not an imported one (ADR-053). */
    public Optional<BigDecimal> latestWeightKg(AccountId account) {
        return store.latestKg(account);
    }

    /** The user's day of the latest weigh-in they made (not an imported one, ADR-053), whenever it was: the weight's last log (K-1020). */
    public Optional<LocalDate> lastWeighInDay(AccountId account) {
        ZoneId zone = zoneOf(account);
        return store.latestMeasuredAt(account).map(at -> at.atZone(zone).toLocalDate());
    }

    /** The step count of each day that has one, from {@code from} to {@code to}, both included (K-220). */
    public Map<LocalDate, Integer> stepsByDay(AccountId account, LocalDate from, LocalDate to) {
        Map<LocalDate, Integer> steps = new LinkedHashMap<>();
        store.activityDays(account, from, to).stream().filter(day -> day.steps() != null).forEach(day -> steps.put(day.day(), day.steps()));
        return steps;
    }

    /** Waist measurements from {@code from} to {@code to}, both included, for the engine's WaistTrend (K-213). */
    public List<WaistTrend.Reading> waists(AccountId account, LocalDate from, LocalDate to) {
        return store.waists(account, from, to).stream().map(waist -> new WaistTrend.Reading(waist.measuredOn(), waist.cm())).toList();
    }
}
