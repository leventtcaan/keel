Pod::Spec.new do |s|
  s.name           = 'AdPrivacy'
  s.version        = '1.0.0'
  s.summary        = 'Turns off what Google's ads SDK collects beyond the ad (K-1554).'
  s.description    = 'Coarse location and the publisher first-party id off, before the SDK starts. Does not link the SDK.'
  s.license        = 'UNLICENSED'
  s.author         = 'keel'
  s.homepage       = 'https://github.com/leventtcaan/keel'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/leventtcaan/keel.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
