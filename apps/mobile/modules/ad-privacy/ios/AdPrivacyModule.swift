import ExpoModulesCore

/// Two switches of Google's ads SDK that react-native-google-mobile-ads 17.6.1 does not reach (K-1554, ADR-283): since iOS SDK 13.12.0 it
/// collects the coarse location of an app that has the location permission, by default; and it keeps an id of its own per app
/// ("publisher first-party id"), by default. Both are turned off here, before the SDK starts.
///
/// The SDK is in the binary only when ads are on (react-native.config.js), so its classes are looked up by name, never linked. Whatever
/// is not found is a "no", and then no ad is asked for (src/ads/adDoor.ts).
public class AdPrivacyModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AdPrivacy")

    // True only when both setters are there and the location one reads back as off.
    AsyncFunction("limit") { () -> Bool in
      let shared = NSSelectorFromString("sharedInstance")
      guard let ads = NSClassFromString("GADMobileAds") as? NSObject.Type, ads.responds(to: shared),
        let instance = ads.perform(shared)?.takeUnretainedValue() as? NSObject,
        instance.responds(to: NSSelectorFromString("requestConfiguration")),
        let configuration = instance.value(forKey: "requestConfiguration") as? NSObject,
        configuration.responds(to: NSSelectorFromString("setCoarseLocationCollectionEnabled:")),
        configuration.responds(to: NSSelectorFromString("setPublisherFirstPartyIDEnabled:"))
      else { return false }
      configuration.setValue(false, forKey: "coarseLocationCollectionEnabled")
      configuration.setValue(false, forKey: "publisherFirstPartyIDEnabled")
      return (configuration.value(forKey: "coarseLocationCollectionEnabled") as? Bool) == false
    }.runOnQueue(.main)
  }
}
