Pod::Spec.new do |s|
  s.name           = 'MetricDiagnostics'
  s.version        = '1.0.0'
  s.summary        = 'Crash and hang reports from MetricKit, kept for our own server (K-1434).'
  s.description    = 'Keeps the shape of MetricKit diagnostics until JavaScript sends them to our own server.'
  s.license        = 'UNLICENSED'
  s.author         = 'keel'
  s.homepage       = 'https://github.com/leventtcaan/keel'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/leventtcaan/keel.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'MetricKit'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
