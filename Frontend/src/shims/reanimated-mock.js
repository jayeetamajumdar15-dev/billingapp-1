const dummyValue = (val) => ({ value: val });
const createAnimatedComponent = (Component) => Component;

const Animated = {
  createAnimatedComponent,
  get View() {
    return require("react-native").View;
  },
  get Text() {
    return require("react-native").Text;
  },
  get ScrollView() {
    return require("react-native").ScrollView;
  },
  get Image() {
    return require("react-native").Image;
  },
};

module.exports = {
  __esModule: true,
  default: Animated,
  makeMutable: dummyValue,
  cancelAnimation: () => {},
  withRepeat: (anim) => anim,
  withSequence: (...anims) => anims[0],
  withTiming: (toValue) => toValue,
  withSpring: (toValue) => toValue,
  withDecay: (toValue) => toValue,
  withDelay: (_, anim) => anim,
  useSharedValue: dummyValue,
  useAnimatedStyle: () => ({}),
  useAnimatedProps: () => ({}),
  useAnimatedRef: () => ({ current: null }),
  useDerivedValue: (fn) => ({ value: fn ? fn() : undefined }),
  useAnimatedReaction: () => {},
  useAnimatedScrollHandler: () => () => {},
  createAnimatedComponent,
  Easing: {
    linear: () => {},
    ease: () => {},
    quad: () => {},
    cubic: () => {},
    bezier: () => () => {},
    in: () => () => {},
    out: () => () => {},
    inOut: () => () => {},
  },
  runOnJS: (fn) => fn,
  runOnUI: (fn) => fn,
};
