import SwiftUI
import AuthenticationServices

struct OnboardingView: View {
    @AppStorage("onboarding.complete") var onboardingComplete = false

    @AppStorage("user.name") private var userName = ""
    @AppStorage("user.hospital") private var hospitalName = ""
    @AppStorage("welcome.complete") private var welcomeComplete = false
    @State private var appleSignInError: String?

    var body: some View {
        ZStack {
            if !welcomeComplete {
                WelcomeView()
                    .transition(.opacity)
            } else {
                loginContent
                    .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.4), value: welcomeComplete)
    }
    
    private var loginContent: some View {
        VStack(spacing: 0) {
            // Welcome header with branding
            VStack(spacing: 16) {
                Image(systemName: "waveform.and.mic")
                    .font(.system(size: 56, weight: .light))
                    .foregroundStyle(DS.coral)
                    .padding(.top, 40)

                Text("Welcome to Radflow")
                    .font(DS.display(34))
                    .multilineTextAlignment(.center)
                    .foregroundStyle(DS.inkAdaptive)

                Text("Dictate. Structure. Share.\nYour reports in seconds.")
                    .font(.system(size: 15))
                    .foregroundStyle(DS.subAdaptive)
                    .multilineTextAlignment(.center)
                    .lineSpacing(3)
            }

            // Profile setup
            VStack(spacing: 16) {
                SettingsTextField(placeholder: "Name (e.g. Dr. Smith)", text: $userName)
                SettingsTextField(placeholder: "Hospital / Practice name", text: $hospitalName)
            }
            .padding(.top, 40)
            .padding(.horizontal, 8)

            Spacer()

            SignInWithAppleButton(.continue) { request in
                request.requestedScopes = [.fullName, .email]
            } onCompletion: { result in
                switch result {
                case .success(let authResults):
                    appleSignInError = nil
                    if let appleIDCredential = authResults.credential as? ASAuthorizationAppleIDCredential {
                        if let email = appleIDCredential.email {
                            UserDefaults.standard.set(email, forKey: "user.appleEmail")
                        }
                        
                        Task {
                            await AuthService.shared.handleAppleCredential(appleIDCredential, doctorName: userName, hospitalName: hospitalName)
                            
                            if AuthService.shared.isSignedIn {
                                completeOnboarding()
                            }
                        }
                    }
                case .failure(let error):
                    if (error as? ASAuthorizationError)?.code != .canceled {
                        appleSignInError = "Apple Sign-In failed in this environment. Please try again on a physical device."
                    }
                    print("Apple sign in failed: \(error.localizedDescription)")
                }
            }
            .signInWithAppleButtonStyle(.black)
            .frame(height: 50)
            .disabled(userName.isEmpty || hospitalName.isEmpty || AuthService.shared.isLoading)
            .opacity(userName.isEmpty || hospitalName.isEmpty ? 0.5 : 1)

            #if targetEnvironment(simulator)
            Button {
                completeOnboarding()
            } label: {
                Text("Continue in Simulator (Skip Apple ID)")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(DS.coral)
                    .frame(maxWidth: .infinity)
                    .frame(height: 46)
                    .background(RoundedRectangle(cornerRadius: 12).strokeBorder(DS.coral.opacity(0.45)))
            }
            .buttonStyle(.plain)
            .padding(.top, 12)
            .disabled(userName.isEmpty || hospitalName.isEmpty)
            .opacity(userName.isEmpty || hospitalName.isEmpty ? 0.5 : 1)
            #endif
            
            if AuthService.shared.isLoading {
                ProgressView()
                    .padding(.top, 16)
            } else if let err = AuthService.shared.errorMessage ?? appleSignInError {
                Text(err)
                    .font(.system(size: 13))
                    .foregroundStyle(.red)
                    .multilineTextAlignment(.center)
                    .padding(.top, 16)
            }
        }
        .padding(32)
        .background(DS.paperAdaptive.ignoresSafeArea())
        .onAppear {
            MedASREngine.shared.preload()
        }
    }

    private func completeOnboarding() {
        UserDefaults.standard.set(true, forKey: "dictation.useMedASR")
        UserDefaults.standard.set(true, forKey: "dictation.liveAI")
        UserDefaults.standard.set(true, forKey: "privacy.auditTrail")
        onboardingComplete = true
    }
}
