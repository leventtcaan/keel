Pod::Spec.new do |s|
  s.name           = 'DocumentText'
  s.version        = '1.0.0'
  s.summary        = 'Reads the words of a PDF or an image on the phone, each with its box (K-1283).'
  s.description    = 'PDFKit for a PDF with text, Vision text recognition for a photo, a screenshot or a scanned page; nothing leaves the phone.'
  s.license        = 'UNLICENSED'
  s.author         = 'keel'
  s.homepage       = 'https://github.com/leventtcaan/keel'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/leventtcaan/keel.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'PDFKit', 'Vision'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
