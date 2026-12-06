import {evaluate as race, inputNames as original, outputNames} from './race.mjs';
export {outputNames};
export const inputNames=[...original,'Speed margin','Curve at speed','Aim at speed'];
export const inputCount=inputNames.length, outputCount=4;
export const evaluate = (policy,seed,opts) => race(policy,seed,{...opts,opponent:false});
