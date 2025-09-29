import React, { useState, useEffect } from 'react';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail
} from 'firebase/auth';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { db, auth, storage } from '../../firebase';
import Swal from 'sweetalert2';

const Login = () => {
  // Auth state
  const [activeTab, setActiveTab] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Password visibility state
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Forgot password state
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState('');
  const [forgotPasswordLoading, setForgotPasswordLoading] = useState(false);
  const [forgotPasswordError, setForgotPasswordError] = useState('');
  const [forgotPasswordSuccess, setForgotPasswordSuccess] = useState('');

  // Password policy state
  const [passwordErrors, setPasswordErrors] = useState([]);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [isPasswordValid, setIsPasswordValid] = useState(false);

  // Additional signup fields
  const [fullName, setFullName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [address, setAddress] = useState('');
  const [businessPermit, setBusinessPermit] = useState(null);
  const [businessRegistration, setBusinessRegistration] = useState(null);
  const [fileError, setFileError] = useState('');
  const [fileUploading, setFileUploading] = useState(false);

  // Login security
  const [loginAttempts, setLoginAttempts] = useState(0);
  const [isBlocked, setIsBlocked] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const navigate = useNavigate();

  // Common weak passwords and patterns
  const commonPasswords = [
    'password', '123456', '123456789', 'qwerty', 'abc123', 'password123',
    'admin', 'letmein', 'welcome', 'monkey', '1234567890', 'password1',
    'superman', 'batman', 'football', 'baseball', 'dragon', 'master',
    'hello', 'freedom', 'whatever', 'princess', 'maggie', 'jordan',
    'michelle', 'mindy', 'patrick', 'martin', 'sunshine', 'shadow',
    'password1234', '12345678', 'qwertyui', 'asdfghjk'
  ];

  // Password policy validation function
  const validatePassword = (password, userInfo = {}) => {
    const errors = [];
    
    // Length check
    if (password.length < 8) {
      errors.push('Must be at least 8 characters long');
    }
    
    // Character type checks
    if (!/[a-z]/.test(password)) {
      errors.push('Must contain at least one lowercase letter');
    }
    
    if (!/[A-Z]/.test(password)) {
      errors.push('Must contain at least one uppercase letter');
    }
    
    if (!/\d/.test(password)) {
      errors.push('Must contain at least one number');
    }
    
    if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password)) {
      errors.push('Must contain at least one special character (!@#$%^&*...)');
    }
    
    // Common password check
    if (commonPasswords.includes(password.toLowerCase())) {
      errors.push('Cannot use common passwords');
    }
    
    // Sequential patterns check
    const sequentialPatterns = [
      '123456', '654321', 'abcdef', 'fedcba', 'qwerty', 'asdf',
      '111111', '222222', '333333', '444444', '555555', '666666',
      '777777', '888888', '999999', '000000', 'aaaaaa', 'bbbbbb'
    ];
    
    for (const pattern of sequentialPatterns) {
      if (password.toLowerCase().includes(pattern)) {
        errors.push('Cannot contain sequential patterns (123456, abcdef, etc.)');
        break;
      }
    }
    
    // Check for keyboard patterns
    const keyboardPatterns = ['qwerty', 'asdfgh', 'zxcvbn', '123qwe', 'qwe123'];
    for (const pattern of keyboardPatterns) {
      if (password.toLowerCase().includes(pattern)) {
        errors.push('Cannot contain keyboard patterns');
        break;
      }
    }
    
    // Personal information check (if available)
    if (userInfo.email) {
      const emailUser = userInfo.email.split('@')[0].toLowerCase();
      if (password.toLowerCase().includes(emailUser) && emailUser.length > 3) {
        errors.push('Cannot contain your email username');
      }
    }
    
    if (userInfo.fullName) {
      const nameParts = userInfo.fullName.toLowerCase().split(' ');
      for (const part of nameParts) {
        if (part.length > 3 && password.toLowerCase().includes(part)) {
          errors.push('Cannot contain your name');
          break;
        }
      }
    }
    
    if (userInfo.businessName) {
      const businessWords = userInfo.businessName.toLowerCase().split(' ');
      for (const word of businessWords) {
        if (word.length > 3 && password.toLowerCase().includes(word)) {
          errors.push('Cannot contain your business name');
          break;
        }
      }
    }
    
    return errors;
  };

  // Handle password change with validation
  const handlePasswordChange = (newPassword) => {
    setPassword(newPassword);
    setPasswordTouched(true);
    
    const userInfo = {
      email,
      fullName,
      businessName
    };
    const errors = validatePassword(newPassword, userInfo);
    setPasswordErrors(errors);
    setIsPasswordValid(errors.length === 0 && newPassword.length > 0);
  };

  // Initialize login attempts and block status
  useEffect(() => {
    const storedAttempts = localStorage.getItem('loginAttempts');
    const storedBlockEndTime = localStorage.getItem('blockEndTime');

    if (storedAttempts) {
      setLoginAttempts(parseInt(storedAttempts));
    }

    if (storedBlockEndTime) {
      const endTime = parseInt(storedBlockEndTime);
      if (endTime > Date.now()) {
        setIsBlocked(true);
        startCountdown(endTime);
      } else {
        clearBlockStatus();
      }
    }
  }, []);

  // Re-validate password when user info changes
  useEffect(() => {
    if (passwordTouched && password && activeTab === 'signup') {
      const userInfo = {
        email,
        fullName,
        businessName
      };
      const errors = validatePassword(password, userInfo);
      setPasswordErrors(errors);
      setIsPasswordValid(errors.length === 0 && password.length > 0);
    }
  }, [email, fullName, businessName, password, passwordTouched, activeTab]);

  const startCountdown = (endTime) => {
    const timer = setInterval(() => {
      const secondsLeft = Math.ceil((endTime - Date.now()) / 1000);

      if (secondsLeft <= 0) {
        clearInterval(timer);
        clearBlockStatus();
      } else {
        setCountdown(secondsLeft);
      }
    }, 1000);

    return () => clearInterval(timer);
  };

  const clearBlockStatus = () => {
    setIsBlocked(false);
    setLoginAttempts(0);
    setCountdown(0);
    localStorage.removeItem('blockEndTime');
    localStorage.setItem('loginAttempts', '0');
  };

  const blockUser = (minutes) => {
    const blockEndTime = Date.now() + (minutes * 60 * 1000);
    setIsBlocked(true);
    localStorage.setItem('blockEndTime', blockEndTime.toString());
    startCountdown(blockEndTime);
  };

  const ensureUserInFirestore = async (user) => {
    try {
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      if (!userDoc.exists()) {
        await setDoc(userDocRef, {
          uid: user.uid,
          email: user.email,
          fullName: user.displayName || "New User",
          businessName: user.displayName || "New User",
          registrationDate: serverTimestamp(),
          status: "active",
          role: "owner",
          lastLogin: serverTimestamp(),
          emailVerified: user.emailVerified,
          createdAt: serverTimestamp(),
          profileComplete: true
        });
      } else {
        await setDoc(userDocRef, {
          lastLogin: serverTimestamp(),
          emailVerified: user.emailVerified
        }, { merge: true });
      }
    } catch (error) {
      console.error("Error ensuring user in Firestore:", error);
    }
  };

  const checkUserStatus = async (userId) => {
    try {
      const docRef = doc(db, "users", userId);
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        return docSnap.data().status || "pending";
      }
      return "pending";
    } catch (error) {
      console.error("Error checking user status:", error);
      return "pending";
    }
  };

  // Forgot Password Handler
  const handleForgotPassword = async (e) => {
    e.preventDefault();
    
    if (!forgotPasswordEmail) {
      setForgotPasswordError('Please enter your email address');
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(forgotPasswordEmail)) {
      setForgotPasswordError('Please enter a valid email address');
      return;
    }

    setForgotPasswordLoading(true);
    setForgotPasswordError('');
    setForgotPasswordSuccess('');

    try {
      await sendPasswordResetEmail(auth, forgotPasswordEmail);
      setForgotPasswordSuccess(
        `Password reset email sent to ${forgotPasswordEmail}. Please check your inbox and follow the instructions to reset your password.`
      );
      
      // Auto-hide success message and close modal after 5 seconds
      setTimeout(() => {
        setShowForgotPassword(false);
        setForgotPasswordSuccess('');
        setForgotPasswordEmail('');
      }, 5000);
      
    } catch (error) {
      console.error('Password reset error:', error);
      
      let errorMessage = 'Failed to send password reset email. Please try again.';
      
      switch (error.code) {
        case 'auth/user-not-found':
          errorMessage = 'No account found with this email address.';
          break;
        case 'auth/invalid-email':
          errorMessage = 'Invalid email address format.';
          break;
        case 'auth/too-many-requests':
          errorMessage = 'Too many password reset attempts. Please try again later.';
          break;
        case 'auth/network-request-failed':
          errorMessage = 'Network error. Please check your internet connection.';
          break;
        default:
          errorMessage = 'An error occurred. Please try again later.';
      }
      
      setForgotPasswordError(errorMessage);
    } finally {
      setForgotPasswordLoading(false);
    }
  };

  // Close forgot password modal
  const closeForgotPasswordModal = () => {
    setShowForgotPassword(false);
    setForgotPasswordEmail('');
    setForgotPasswordError('');
    setForgotPasswordSuccess('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();

    if (isBlocked) {
      setError(`Account temporarily blocked. Try again in ${formatTime(countdown)}.`);
      return;
    }

    if (!email || !password) {
      setError('Please enter both email and password');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      
      // EMAIL VERIFICATION
      if (!user.emailVerified) {
        setError('Please verify your email before logging in. Check your inbox for the verification link.');
        setLoading(false);
        return;
      }
      
      await ensureUserInFirestore(user);
      
      const status = await checkUserStatus(user.uid);
      if (status !== "active") {
        throw new Error("Your account is pending approval. Please contact support.");
      }
      
      clearBlockStatus();
      navigate('/dashboard');
    } catch (error) {
      if (error.message.includes("pending approval")) {
        setError(error.message);
        navigate('/pending-approval');
      } else {
        handleLoginError(error);
      }
    } finally {
      setLoading(false);
    }
  };

  // Handles file validation for both business permit and registration
  const handleFileChange = (e, setFile, fileType) => {
    const file = e.target.files[0];
    setFileError('');

    if (file) {
      const validTypes = ['application/pdf', 'image/jpeg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        setFileError(`Please upload a PDF, JPEG, or PNG file for ${fileType}`);
        setFile(null);
        return;
      }
      
      if (file.size > 5 * 1024 * 1024) {
        setFileError(`File size must be less than 5MB for ${fileType}`);
        setFile(null);
        return;
      }
      
      setFile(file);
    }
  };

  const handleBusinessPermitChange = (e) => {
    handleFileChange(e, setBusinessPermit, 'Business Permit');
  };

  const handleBusinessRegistrationChange = (e) => {
    handleFileChange(e, setBusinessRegistration, 'Business Registration');
  };

  // Updated document upload function to use owner_docu/ folder structure
  const uploadDocument = async (userId, file, documentType) => {
    if (!file) return null;
    
    try {
      // Make sure storage is properly imported and available
      if (!storage) {
        throw new Error("Storage is not initialized. Check your firebase.js configuration.");
      }
      
      // Create a file path that stores documents in owner_docu/ folder
      const timestamp = new Date().getTime();
      const sanitizedBusinessName = businessName.replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
      const fileExtension = file.name.split('.').pop();
      const fileName = `${sanitizedBusinessName}_${documentType}_${timestamp}.${fileExtension}`;
      
      // Create the storage reference with owner_docu/ path structure
      const storageRef = ref(
        storage, 
        `owner_docu/${userId}/${fileName}`
      );
      
      // Upload the file
      const uploadTask = await uploadBytes(storageRef, file);
      console.log(`${documentType} uploaded successfully to owner_docu/`);
      
      // Get the download URL
      const downloadURL = await getDownloadURL(storageRef);
      
      return {
        url: downloadURL,
        path: storageRef.fullPath,
        fileName: fileName,
        uploadedAt: timestamp,
        fileType: file.type,
        fileSize: file.size,
        documentType: documentType
      };
    } catch (error) {
      console.error(`Error uploading ${documentType}:`, error);
      throw new Error(`Failed to upload ${documentType}: ${error.message}`);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();

    if (!email || !password || !confirmPassword || !fullName || !businessName || !contactNumber || !address || !businessPermit || !businessRegistration) {
      setError('Please fill out all fields and upload all required documents');
      return;
    }

    // Check password policy compliance
    if (!isPasswordValid || passwordErrors.length > 0) {
      setError('Please ensure your password meets all security requirements.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    const phoneRegex = /^\+?[0-9]{10,15}$/;
    if (!phoneRegex.test(contactNumber.replace(/\s/g, ''))) {
      setError('Please enter a valid contact number');
      return;
    }

    setLoading(true);
    setError('');
    setFileUploading(true);

    try {
      // 1. Create auth user
      const { user } = await createUserWithEmailAndPassword(auth, email, password);

      // 2. Update profile with display name
      await updateProfile(user, { displayName: businessName });

      // 3. Upload documents to owner_docu/ folder with specific document types
      const permitData = await uploadDocument(user.uid, businessPermit, 'business_permit');
      const registrationData = await uploadDocument(user.uid, businessRegistration, 'business_registration');

      // 4. Create user document in Firestore with emailVerified set to FALSE initially
      // IMPORTANT: Store the password in plain text as requested
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        email: user.email,
        password: password, // Store password in plain text in Firestore
        fullName: fullName,
        businessName: businessName,
        contactNumber,
        address,
        businessDocuments: {
          permit: permitData,
          registration: registrationData
        },
        role: "owner",
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
        status: "pending", // Account is pending until admin approval
        emailVerified: false, // Initially set to false - will be updated when user verifies
        passwordPolicyCompliant: true, // Mark that this password meets current policy
        accountCreationDate: serverTimestamp()
      });

      // 5. Send verification email
      await sendEmailVerification(user);

      // 6. Show success alert with clear instructions
      await Swal.fire({
        title: "Account Created Successfully!",
        html: `
          <p>Your account has been created and is pending admin approval.</p>
          <p><strong>Important:</strong> Please check your email <strong>(${user.email})</strong> and click the verification link before attempting to log in.</p>
          <p>You will not be able to log in until your email is verified.</p>
        `,
        icon: "success",
        confirmButtonText: "Got it!"
      });

      // 7. Switch to login tab
      setActiveTab('login');
      resetForm();
    } catch (error) {
      let errorMessage = 'Failed to create account';

      switch (error.code) {
        case 'auth/email-already-in-use':
          errorMessage = 'Email already in use';
          break;
        case 'auth/invalid-email':
          errorMessage = 'Invalid email address';
          break;
        case 'auth/weak-password':
          errorMessage = 'Password is too weak';
          break;
        default:
          console.error("Signup error:", error);
          errorMessage = 'Error during registration. Please try again.';
      }

      setError(errorMessage);
    } finally {
      setLoading(false);
      setFileUploading(false);
    }
  };

  const handleLoginError = (error) => {
    const newAttempts = loginAttempts + 1;
    setLoginAttempts(newAttempts);
    localStorage.setItem('loginAttempts', newAttempts.toString());

    let errorMessage = 'Invalid email or password';
    let blockDuration = 0;

    switch (newAttempts) {
      case 5:
        blockDuration = 1;
        errorMessage = 'Too many attempts. Blocked for 1 minute.';
        break;
      case 10:
        blockDuration = 5;
        errorMessage = 'Too many attempts. Blocked for 5 minutes.';
        break;
      case 15:
        blockDuration = 15;
        errorMessage = 'Too many attempts. Blocked for 15 minutes.';
        break;
      default:
        errorMessage += ` (Attempt ${newAttempts})`;
    }

    if (blockDuration > 0) {
      blockUser(blockDuration);
    }

    setError(errorMessage);
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const resetForm = () => {
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setFullName('');
    setBusinessName('');
    setContactNumber('');
    setAddress('');
    setBusinessPermit(null);
    setBusinessRegistration(null);
    setError('');
    setFileError('');
    setPasswordErrors([]);
    setPasswordTouched(false);
    setIsPasswordValid(false);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const switchTab = (tab) => {
    setActiveTab(tab);
    resetForm();
  };

  // Password visibility toggle
  const togglePasswordVisibility = () => {
    setShowPassword(!showPassword);
  };

  const toggleConfirmPasswordVisibility = () => {
    setShowConfirmPassword(!showConfirmPassword);
  };

  // Password Policy Component
  const PasswordPolicyIndicator = () => {
    if (!passwordTouched || !password) return null;

    return (
      <div className={`mt-2 p-3 rounded-md border text-sm ${
        isPasswordValid ? 'bg-green-900 border-green-700' : 'bg-red-900 border-red-700'
      }`}>
        <div className="flex items-center mb-2">
          <svg 
            className={`w-4 h-4 mr-2 ${isPasswordValid ? 'text-green-400' : 'text-red-400'}`} 
            fill="currentColor" 
            viewBox="0 0 20 20"
          >
            {isPasswordValid ? (
              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
            ) : (
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            )}
          </svg>
          <h4 className={`font-medium ${isPasswordValid ? 'text-green-200' : 'text-red-200'}`}>
            {isPasswordValid ? 'Password meets all requirements' : 'Password Requirements'}
          </h4>
        </div>
        {!isPasswordValid && passwordErrors.length > 0 && (
          <ul className="text-xs text-red-200 space-y-1 ml-6">
            {passwordErrors.map((error, index) => (
              <li key={index} className="flex items-center">
                <span className="text-red-400 mr-2">•</span>
                {error}
              </li>
            ))}
          </ul>
        )}
        {isPasswordValid && (
          <p className="text-xs text-green-200 ml-6">
            Your password is strong and secure
          </p>
        )}
      </div>
    );
  };

  // Forgot Password Modal Component
  const ForgotPasswordModal = () => {
    if (!showForgotPassword) return null;

    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
        <div className="bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4">
          <div className="p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-white">Reset Password</h2>
              <button
                onClick={closeForgotPasswordModal}
                className="text-gray-400 hover:text-white transition-colors"
                disabled={forgotPasswordLoading}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            
            <p className="text-gray-300 text-sm mb-6">
              Enter your email address and we'll send you a link to reset your password.
            </p>
            
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-sm font-medium text-white mb-2">
                  Email Address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  placeholder="example@gmail.com"
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                  value={forgotPasswordEmail}
                  onChange={(e) => setForgotPasswordEmail(e.target.value)}
                  disabled={forgotPasswordLoading}
                  required
                />
              </div>
              
              {forgotPasswordError && (
                <div className="p-3 bg-red-900 border border-red-700 text-white rounded-md text-sm">
                  {forgotPasswordError}
                </div>
              )}
              
              {forgotPasswordSuccess && (
                <div className="p-3 bg-green-900 border border-green-700 text-white rounded-md text-sm">
                  {forgotPasswordSuccess}
                </div>
              )}
              
              <div className="flex space-x-3">
                <button
                  type="button"
                  onClick={closeForgotPasswordModal}
                  className="flex-1 py-2 px-4 border border-gray-600 rounded-md text-gray-300 hover:text-white hover:border-gray-500 transition-colors"
                  disabled={forgotPasswordLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`flex-1 py-2 px-4 rounded-md text-white font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 ${
                    forgotPasswordLoading ? 'bg-blue-700' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                  disabled={forgotPasswordLoading}
                >
                  {forgotPasswordLoading ? (
                    <div className="flex items-center justify-center">
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      Sending...
                    </div>
                  ) : (
                    'Send Reset Link'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-gray-800">
      {/* Auth Form Section - Fixed height and scroll */}
      <div className="w-full lg:w-1/2 flex items-start justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-2xl bg-gray-800 rounded-lg shadow-md p-6 text-white my-8">
          {/* Only show tabs when in signup mode */}
          {activeTab === 'signup' && (
            <div className="flex mb-6">
              <button
                className="flex-1 py-3 text-center font-medium text-blue-400 border-b-2 border-blue-400"
              >
                Sign Up
              </button>
            </div>
          )}

          {activeTab === 'login' ? (
            <>
              <div className="text-center mb-8">
                <h1 className="text-2xl font-bold text-white mb-2">Welcome Back</h1>
                <p className="text-gray-300">Sign in to your car rental dashboard</p>
              </div>
              
              <form onSubmit={handleLogin} className="space-y-6">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-white mb-1">
                    Email Address
                  </label>
                  <div className="relative">
                    <input
                      id="email"
                      type="email"
                      placeholder="example@gmail.com"
                      className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      disabled={isBlocked || loading}
                    />
                  </div>
                </div>
                
                <div>
                  <label htmlFor="password" className="block text-sm font-medium text-white mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      type="password"
                      placeholder="••••••••"
                      className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={isBlocked || loading}
                    />
                  </div>
                </div>
                
                {error && (
                  <div className="p-3 bg-red-900 border border-red-700 text-white rounded-md text-sm">
                    {error}
                  </div>
                )}
                
                {isBlocked ? (
                  <div className="p-3 bg-yellow-900 border border-yellow-700 text-white rounded-md text-center">
                    Account temporarily blocked. Try again in {formatTime(countdown)}
                  </div>
                ) : (
                  <button
                    type="submit"
                    className={`w-full py-3 px-4 rounded-md text-white font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 ${
                      loading ? 'bg-blue-700' : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                    disabled={loading}
                  >
                    {loading ? (
                      <div className="flex items-center justify-center">
                        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                        </svg>
                        Processing...
                      </div>
                    ) : (
                      'Login'
                    )}
                  </button>
                )}
                
                <div className="text-center text-sm text-gray-300">
                  <button
                    type="button"
                    onClick={() => setShowForgotPassword(true)}
                    className="font-medium text-blue-400 hover:text-blue-300 transition-colors focus:outline-none focus:underline"
                  >
                    Forgot your password?
                  </button>
                </div>
              </form>
              
              <div className="mt-6 text-center text-sm text-gray-300">
                <p>
                  Don't have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchTab('signup')}
                    className="font-medium text-blue-400 hover:text-blue-300 transition-colors focus:outline-none focus:underline"
                  >
                    Sign up now
                  </button>
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="text-center mb-6">
                <h1 className="text-2xl font-bold text-white mb-2">Register Your Business</h1>
                <p className="text-gray-300">Create an account to manage your car rental business</p>
              </div>
              
              <form onSubmit={handleSignup} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-gray-750 p-4 rounded-lg border border-gray-600">
                  <h3 className="text-lg font-semibold text-white mb-4">Basic Information</h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Email */}
                    <div className="md:col-span-2">
                      <label htmlFor="signup-email" className="block text-sm font-medium text-white mb-1">
                        Email Address <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        placeholder="example@gmail.com"
                        className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={loading}
                        required
                      />
                    </div>
                    
                    {/* Full Name */}
                    <div>
                      <label htmlFor="full-name" className="block text-sm font-medium text-white mb-1">
                        Full Name <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="full-name"
                        type="text"
                        placeholder="Your Full Name"
                        className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        disabled={loading}
                        required
                      />
                    </div>
                    
                    {/* Business Name */}
                    <div>
                      <label htmlFor="business-name" className="block text-sm font-medium text-white mb-1">
                        Business Name <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="business-name"
                        type="text"
                        placeholder="Your Business Name"
                        className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        disabled={loading}
                        required
                      />
                    </div>
                    
                    {/* Contact Number and Address on same row */}
                    <div>
                      <label htmlFor="contact-number" className="block text-sm font-medium text-white mb-1">
                        Contact Number <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="contact-number"
                        type="tel"
                        placeholder="09123456789"
                        className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                        value={contactNumber}
                        onChange={(e) => setContactNumber(e.target.value)}
                        disabled={loading}
                        required
                      />
                    </div>
                    
                    <div>
                      <label htmlFor="address" className="block text-sm font-medium text-white mb-1">
                        Business Address <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="address"
                        type="text"
                        placeholder="Enter your business address"
                        className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        disabled={loading}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Document Upload Section */}
                <div className="bg-gray-750 p-4 rounded-lg border border-gray-600">
                  <h3 className="text-lg font-semibold text-white mb-4">Business Documents</h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Business Permit Upload */}
                    <div>
                      <label htmlFor="business-permit" className="block text-sm font-medium text-white mb-1">
                        Business Permit <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="business-permit"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-500 file:text-white hover:file:bg-blue-600"
                        onChange={handleBusinessPermitChange}
                        disabled={loading}
                        required
                      />
                      <p className="mt-1 text-xs text-gray-300">
                        PDF, JPEG, PNG - max 5MB
                      </p>
                      {businessPermit && (
                        <p className="mt-1 text-sm text-green-300 truncate">
                          ✓ {businessPermit.name}
                        </p>
                      )}
                    </div>

                    {/* Business Registration Upload */}
                    <div>
                      <label htmlFor="business-registration" className="block text-sm font-medium text-white mb-1">
                        Business Registration <span className="text-red-400">*</span>
                      </label>
                      <input
                        id="business-registration"
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="w-full px-4 py-2 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-500 file:text-white hover:file:bg-blue-600"
                        onChange={handleBusinessRegistrationChange}
                        disabled={loading}
                        required
                      />
                      <p className="mt-1 text-xs text-gray-300">
                        PDF, JPEG, PNG - max 5MB
                      </p>
                      {businessRegistration && (
                        <p className="mt-1 text-sm text-green-300 truncate">
                          ✓ {businessRegistration.name}
                        </p>
                      )}
                    </div>
                  </div>
                  
                  {fileError && (
                    <p className="mt-2 text-sm text-red-300">
                      {fileError}
                    </p>
                  )}
                </div>

                {/* Password Section */}
                <div className="bg-gray-750 p-4 rounded-lg border border-gray-600">
                  <h3 className="text-lg font-semibold text-white mb-4">Account Security</h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Password */}
                    <div>
                      <label htmlFor="signup-password" className="block text-sm font-medium text-white mb-1">
                        Password <span className="text-red-400">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="signup-password"
                          type={showPassword ? "text" : "password"}
                          placeholder="••••••••"
                          className={`w-full px-4 py-3 pr-12 bg-gray-700 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white ${
                            passwordTouched && passwordErrors.length > 0 ? 'border-red-500' : 'border-gray-600'
                          }`}
                          value={password}
                          onChange={(e) => handlePasswordChange(e.target.value)}
                          disabled={loading}
                          required
                          minLength="8"
                        />
                        {password && (
                          <button
                            type="button"
                            onClick={togglePasswordVisibility}
                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                          >
                            {showPassword ? (
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.878L21 21" />
                              </svg>
                            ) : (
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            )}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-gray-300">
                        8+ chars, upper/lower/numbers/symbols
                      </div>
                    </div>

                    {/* Confirm Password */}
                    <div>
                      <label htmlFor="confirm-password" className="block text-sm font-medium text-white mb-1">
                        Confirm Password <span className="text-red-400">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="confirm-password"
                          type={showConfirmPassword ? "text" : "password"}
                          placeholder="••••••••"
                          className={`w-full px-4 py-3 pr-12 bg-gray-700 border rounded-md focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white ${
                            confirmPassword && password !== confirmPassword ? 'border-red-500' : 'border-gray-600'
                          }`}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          disabled={loading}
                          required
                        />
                        {confirmPassword && (
                          <button
                            type="button"
                            onClick={toggleConfirmPasswordVisibility}
                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-white"
                          >
                            {showConfirmPassword ? (
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.878L21 21" />
                              </svg>
                            ) : (
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            )}
                          </button>
                        )}
                      </div>
                      {confirmPassword && password !== confirmPassword && (
                        <p className="mt-1 text-xs text-red-300">
                          Passwords do not match
                        </p>
                      )}
                    </div>
                  </div>
                  
                  <PasswordPolicyIndicator />
                </div>
                
                {error && (
                  <div className="p-3 bg-red-900 border border-red-700 text-white rounded-md text-sm">
                    {error}
                  </div>
                )}
                
                <button
                  type="submit"
                  className={`w-full py-3 px-4 rounded-md text-white font-medium focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 ${
                    loading || fileUploading || !isPasswordValid ? 'bg-gray-600 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                  disabled={loading || fileUploading || !isPasswordValid}
                >
                  {loading ? (
                    <div className="flex items-center justify-center">
                      <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      {fileUploading ? 'Uploading Files...' : 'Creating Account...'}
                    </div>
                  ) : !isPasswordValid ? (
                    'Create Account'
                  ) : (
                    'Register Business'
                  )}
                </button>
                
                <div className="mt-6 text-center text-sm text-gray-300">
                  <p>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchTab('login')}
                      className="font-medium text-blue-400 hover:text-blue-300 transition-colors focus:outline-none focus:underline"
                    >
                      Login
                    </button>
                  </p>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
      
      {/* Welcome Section */}
      <div className="hidden lg:flex lg:w-1/2 bg-gradient-to-br from-blue-900 to-blue-700 items-center justify-center p-12">
        <div className="text-center text-white max-w-lg">
          <h1 className="text-3xl font-bold mb-6">
            {activeTab === 'login' ? 'Welcome Back!' : 'Join Our Platform'}
          </h1>
          <p className="text-xl mb-8">
            {activeTab === 'login'
              ? 'Access your car rental owner dashboard to manage vehicles, bookings, and customers.'
              : 'Register your business and start managing your car rental operations with our comprehensive tools.'}
          </p>
          {activeTab === 'signup' && (
            <div className="bg-blue-800 bg-opacity-50 rounded-lg p-4 mb-8">
              <h3 className="font-semibold mb-2">🔒 Secure Registration</h3>
              <p className="text-sm text-blue-200">
                Your business information is encrypted and secured. All documents are safely stored and will be reviewed for verification.
              </p>
            </div>
          )}
          <div className="flex justify-center">
            <div className="w-16 h-1 bg-blue-300 rounded-full"></div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal />
    </div>
  );
};

export default Login;