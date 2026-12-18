/**
 * A small list of common English words. Testers with the "new" situation see page
 * words outside this list covered, because a person new to a subject skims past
 * words they do not know. About 1,100 words: enough to hold everyday language
 * while letting domain words (like "kibitz" or "onboarding") stand out.
 */
const WORDS = `
a about above accept across act action add address afraid after afternoon again age
ago agree air all allow almost alone along already also always am among amount an
and anger angry animal another answer any anyone anything appear apple apply area
argue arm around arrive art as ask asleep at attack attention aunt away baby back
bad bag ball bank bar base basic be bean bear beat beautiful because become bed
been before begin behind believe bell below beside best better between beyond big
bill bird birth bit black block blood blue board boat body book born both bottle
bottom bowl box boy brain branch bread break breakfast breath bring broad brother
brown build burn bus business busy but buy by call calm camera camp can cap car
card care carry case cash cat catch cause cell center central century certain
chair chance change character charge chart chase cheap check cheese chest chicken
chief child choice choose church circle city class clean clear clever climb clock
close cloth clothes cloud coast coat coffee cold collect college color comb come
common community company compare complete computer concern condition consider
contain continue control cook cool copy corn corner correct cost could count
country couple course court cover cow create cross crowd cry cup current cut
dance dark date daughter day dead deal dear death decide decision deep degree
delicious describe design desk detail develop die difference dinner direct
direction dirty discover distance divide do doctor dog dollar door double doubt
down draw dream dress drink drive drop dry during dust duty each ear early earn
earth easy eat edge egg eight either electric element else empty end enemy energy
engine english enjoy enough enter entire equal escape especially even evening
event ever every everyone everything exact example except exist expect expensive
experience explain express extra eye face fact factory fail fair fall false
family famous far farm fast fat father fear feed feel female few field fight
figure fill film final find fine finger finish fire first fish fit five fix flat
floor flower fly follow food foot for force foreign forest forget form former
forward four free fresh friend from front fruit full fun funny future game gap
garden gas gate general get gift girl give glad glass glove go goal goes gold
good grade grand grass gray great green ground group grow guard guess guest guide
gun hair half hand hang happen happy hard hat hate have he head health hear heart
heat heavy height hello help her here hero hide high hill history hit hold hole
holiday home honest honey hope horse hospital hot hotel hour house how huge human
hundred hungry hunt hurry husband ice idea if ill imagine important improve in
inch include increase indeed industry inside instead interest into invite iron
island issue it item jacket job join joke journey joy jump just keep key kick
kid kind king kitchen knee knife knock know lack lady lake land language large
last late laugh law lay lead learn least leave left leg lend length less lesson
let letter library lie life lift light like limit line lion lip list listen
little live local lock lonely long look lose loss lot loud love low luck lunch
machine main major make male man manage many map mark market marry match matter
may maybe meal mean measure meat medicine meet member memory mention message
metal method middle might mile milk mind mine minute miss mistake mix model
modern moment money month moon more morning most mother mountain mouth move much
music must my name narrow nation native nature near neat necessary neck need
neighbor neither nervous never new news next nice night nine no nod noise none
noon nor normal north nose not note nothing notice now number nurse object ocean
of off offer office often oil old on once one only open or orange order other
ought our out outside over own page pain paint pair paper paragraph parent park
part party pass past path pay peace pen pencil people perfect perhaps period
permit person phone photo pick picture piece place plain plan plane plant plate
play please pleasure plenty pocket point police policy polite poor popular
position possible post pot potato pound power practice prepare present president
press pretty prevent price pride print prison private prize probably problem
produce product program promise protect proud public pull pump punish pupil
pure purple purpose push put quality quarter question quick quiet quite race
radio rain raise reach read ready real reason receive recent record red reduce
refuse regard region regular relate relax remain remember remove rent repair
repeat reply report represent request rescue rest result return rich ride right
ring rise risk river road rock role roll roof room root rope rough round row
rub rule run sad safe sail salt same sand save say scene school science score
sea season seat second secret see seem sell send sense separate serious serve
service set settle seven several sex shade shadow shake shall shape share sharp
she sheep sheet shelf shine ship shirt shoe shop short should shoulder shout
show shut sick side sign silence silver similar simple since sing single sink
sister sit site six size skill skin sky sleep slow small smell smile smoke snow
so soft soil soldier solid solve some son song soon sorry sound soup south
space speak special speed spell spend spoon sport spot spread spring square
stage stairs stand star start state station stay steal steam step stick still
stone stop store storm story straight strange stream street stretch strong
student study stuff subject succeed success such sudden sugar suggest suit
summer sun supply support suppose sure surprise sweet swim system table tail
take talk tall taste teach team tear telephone tell ten term test than thank
that the theater their them then there these they thick thin thing think third
this those though thought thousand three through throw tie time tiny tip title
to today toe together tomorrow ton tonight too tool tooth top total touch
tour toward towel town track trade train travel treat tree trip trouble truck
true trust truth try turn twelve two type uncle under understand unit until
up upon upper use usual valley value various very victory view village visit
voice vote wait wake walk wall want war warm warn wash watch water wave way
we weak wear weather week weigh welcome well west wet what wheel when where
which while white who whole why wide wife wild will win wind window wine wing
winter wire wise wish with within without woman wonder wood word work world
worry worth wrap write wrong yard year yellow yes yesterday yet you young
zero zone ability absolutely access adult advantage agreement ahead allowance
alternative announce annual apparent assistant attorney audience author
available aware aware balance bandage basically bearing belief benefit beside
beyond birthdate blame blind bold border bottle bottom brief bright brilliant
budget bullet bunch burden cabinet cable calculate candidate candle capable
capital caption captive carriage casual catalog category caution ceiling
celebrate ceremony certificate chapter charm chart chase cheek chemical
chicken childhood chop civilian claim clay clerk cliff climate clinic clothes
cluster coach coincidence collar colleague combine comfort comic comment
commercial commit companion compare compete complain comprehensive concept
conclude concrete conflict confuse congress connect conscious consequence
conservative constant contest context contract contrast contribute convenient
conversation convince cope core correlation cottage cotton council counsel
counter couple courage cousin crash crazy cream creature crisis criterion
critic crop crown culture curl currency curve cute daily damage damp dare
data deadline debt decade decide decrease dedicate deeply defend deficit
delay demand dense deny department depend depict deploy deposit depth deputy
deserve desire desperate destination destroy detail detect device devote
diagram dialogue diet differ difficulty digit dignity dimension dinner
diploma direct dirt disagree disappear disaster discipline dismiss display
distance distinct distribute district diverse divide divorce document
domestic dominate double doubt downtown dozen draft drama drastic draw
drawer dried driver drop drought drown drug drum dry drunk durable during
dust duty dynamic eager earnest earnings ease ecology economy edge edit
editor educate efficiency effort elaborate elbow elder elect emergency
emission emotion emphasize empire employee employer empower enable
encounter encourage endless enforce engage engineer enhance enjoy
enormous enough ensure enter enterprise entertainment enthusiasm entire
entitle entrance entry envelope environment episode equal equilibrium
equipment equivalent era error essay essential establish estate estimate
ethnic evaluate evidence evolve exact examine except exchange excite
exclude excuse execute exercise exhaust exhibit expand expect expedition
expense experiment expert expire explain explicit explode explore export
expose extend extent external extra extreme fabric facility factor faculty
fade failure faint faith fake fame fancy fantasy fashion fasten fate fault
favor feast feather feature federal fee fellow female fence ferry fever
fiber fiction file finance finding firm fiscal fisher flavor flexible
fling float flood floor flour flourish fluid flush fold folk fond footage
fool forbid forecast forge formal format former fossil foster fraction
fragment frame frequent freshman friction fringe frontier frozen function
fund fundamental funeral funny furnace furniture further fuss gadget gain
gallery gallon gamble garbage garage gasoline gather gauge gaze gear
gender gene generous genius gentle genuine ghost giant gift ginger glance
glory goal govern grade gradual grain grand grant graph grasp grateful
gravity grease greenhouse grief grill grip groan grocery gross ground
growth guarantee guard guest guidance gutter habitat hallway handicap
handle harbor hardware harm harvest haste hatch hatred haunt haven hazard
headache headline heal heap hedge hefty hesitate highlight highway hillside
hint hire hobby hollow homage honest honey honor hook horizon hospital
hostel hostile hotel humble humor hunger hurdle hurt hut iceberg ideal
identify idle ignore illegal illuminate illustrate image imaginary immense
immune impact impair implement implicate import impose impress improve
impulse incident include indicate individual industry infant infect
infer inform ingredient inhabit inherit initial initiative inject injury
inmate inner innocent innovate input inquiry insect insert inside insight
insist inspect inspire install instance instinct institute instruct
instrument insult insurance intact intake integrate intense interact
interfere internal international internet interpret interrupt interval
intervene interview intimate introduce invade invent inventory invest
investigate invite invoice involve ironic irrigate isolate issue item
ivory jacket jail jealous jetty jewel joint journal judge juice jumble
junction jungle junior jury justify keen kettle keyboard kidney kindly
kingdom kitchen knee kneel knife knock knowledge label labor laboratory
ladder landslide lantern lapel laptop largely laser lash lasso launch
laundry lawsuit layer layout lazy leadership league leap lecture legacy
legend legitimate leisure lemon lend length lens leopard lesson letter
liable liberal liberty librarian license lifestyle lifetime lightning
likely limb lime linear lipstick literal literature litter livestock
loan lobby local locate lodge loft logic lonely loose lord lottery
lounge loyal luggage lumber lump lung luxury machine magazine magic
magnet maid mailbox mainstream maintain major makeup mammal manage
mandate maneuver manufacture manuscript marble margin marine market
marriage marshal martial marvel mask massive match material mattress
mature maximize measure medal media medical medium meltdown memory
mental mention menu merchant mercy merely merge merit mesa message
metal method microscope midnight might migrate mild military million
mineral minimal minister minor minus minute miracle mirror missile
mission mistake mixture mobile mode moderate modest modify moisture
moment monitor monkey monopoly moral mortgage motel motion motivate
motor mount mouse movement muscle museum mutual mystery myth nail
naked name napkin narrow nasty nation native natural naughty naval
neat necessary neck negative neglect neighbor nephew nest net network
neutral nevertheless newly nickname niece nightmare nitrogen noble
nominate nonsense noodle normal northwest notable notice notion
novel nowhere nuclear numerous nurse nursery nurture nutrition
obedient object oblige observe obstacle obtain occasion occupy occur
ocean odd offend offer officer offset often olive omit onion online
onset opinion opponent opportunity oppose opposite optical optimistic
option orbit orchard orchestra ordinary organ organize origin orphan
ounce outcome outdoor outfit outlet outline outlook output outrage
oven overall overcome overhead overlap overlook oversee owe own
owner oxygen pace pacific package packet paddle palace palm pamphlet
panel panic pantry parade paragraph parcel pardon parent parish
parking parliament parlor partial participate particle particular
partner party pass passage passenger passion passport pasta paste
pastor patch path patient patrol pattern pause pavement payment
peaceful peak peanut pearl peasant peculiar pedal peer penalty
pension people pepper percent perceive perfect perform perhaps
period permanent permit persist personal perspective persuade
pessimistic petal petition phantom pharmacy phase phenomenon
philosophy phone photo phrase physical physician piano pier
pigeon pile pilgrim pillar pillow pinch pioneer pipeline pistol
pitch pity pizza plague plain plaintiff planet planning plant
plasma plate plateau platform plausible player plea pleasant
pleasure pledge plentiful plot plug plunge plural pocket podcast
poem poet pointed police policy polish polite political pollution
pond pony pool poor pop popular porch pore pork port portion
portrait positive possess postcard poster potato pottery poultry
poverty powder practical practitioner praise pray preach precise
predict prefer pregnant prejudice preliminary premise premium
prepare presence preserve pretend pretty prevent previous prey
primary prime primitive prince principal principle print prior
priority privacy private privilege prize probable procedure
process proclaim produce product profession professor profile
profit profound program progress prohibit project prolong
prominent promise promote prompt proof proper property proportion
proposal propose prospect prosper protect protein protest proud
provide province provision provoke psychology public publish
pudding pumpkin punish pupil purchase pure purple purpose pursue
puzzle pyramid qualify quantity quarry quarter queen query quest
question queue quick quiet quilt quota quotation rabbit race
rack radar radiate radical radio railroad rainbow rainy raise
rally random range rank rapid rare rash rate rather rating
ratio rational rattle raw ray react reader readily realize
realm reason rebel recall receipt receive recent recipe recite
recognize recommend record recover recruit rectangle red
reduce refer refine reflect reform refuge refund refuse
regard region register regret regular rehearse reign reinforce
reject relate relax release relevant reliable relief religion
rely remain remark remedy remember remind remote remove rent
repair repeat replace reply report represent reproduce republic
reputation request require rescue research resemble reserve
residence resign resist resolve resort resource respect respond
restore restrict result resume retail retain retire retreat
return reveal revenue reverse review revise revive revolt
reward rhythm ribbon riddle ridge rifle right rigid ring
rinse riot ripple risk rival river roadside roast robot
rock rocket rod romance roof rookie room root rope rose
rot rotate rough round route routine row royal rubber
rude rug ruin rumor runner rural rush rust sacred sacrifice
saddle safety sailor salad salary sale salmon salon salt
sample sanction satellite satisfaction sauce sausage saving
scale scan scandal scare scatter scene scent schedule scheme
scholar science scissors scope scout scramble scrap scratch
scream screen screw script scrutiny sculpture seal search
season seat second secret section sector secure sediment
seek segment seize seldom select self seller semester seminar
senior sense sentence separate sequence serial series
serious sermon serve service session settle several severe
shade shadow shaft shake shallow shame shape share shark
sharp shatter shave shelf shelter shepherd sheriff shield
shift shine shiny shirt shiver shock shoot shopping shore
short shortage shoulder shove shower shrimp shrink shrug
shuffle shutter sick side siege sigh sight sign signal
signature significant silence silent silicon silk silver
similar simple simulate sincere single sink site situation
sketch ski skill skin skirt skull slab slam slate sled
slice slide slight slogan slope slow small smart smash
smell smile smoke smooth snack snake sneak snow soak
soap social society sock soda sofa soft soil solar
soldier sole solid solve somebody somehow someone something
sometimes somewhere sonar song soon sophisticated sore
sorrow sorry sort soul sound soup source south souvenir
soybean space spade spare spark speak special species
specific specimen spectrum speech speed spell spend sphere
spice spider spill spin spine spirit splash split spoil
sponsor spoon sport spotlight spouse spray spread spring
sprinkle sprout spy square squeeze stable stadium staff
stage stairway stake stale stall stamp stand standard
staple starve statement station statistics statue status
steady steak steal steam steel steep steer stem step
stern stick stiff still sting stir stitch stock stomach
stone stool stopwatch storage store storm story stove
straight strain strand strange strap strategy straw
stream street strength stress stretch strict strike
string strip stroke strong structure struggle stub
stuck student studio study stuff stumble stun sturdy
style subject submit substance substitute subtle suburb
succeed success such sudden suffer sugar suggest suit
suitcase sulfur sum summarize summer summit sun super
supply support suppose supreme surface surgeon surplus
surprise surround survey survive suspect suspend
sustain swallow swamp swear sweat sweater sweep sweet
swell swift swim swing switch sword symbol sympathy
symptom syrup system table tablet tackle tactic tag
tail talent talk tall tank tape target task taste
tattoo tavern taxi teach team tear tease technique
technology teeth telephone telescope television tell
temper temperature temple temporary tempt tenant
tend tender tennis tension tent term terrible territory
terror testimony text texture thank theater theme
theory therapy therefore thesis thick thief thin thing
think third thirst thorough though thought thousand
thread threat thrill throat throne throw thumb thunder
ticket tide tidy tie tight tile till timber time
tin tiny tip tired title toast tobacco today toe
together toilet token tomato tomorrow ton tone tongue
tonight tool tooth top topic torch tornado torture
total touch tour tourist tournament toward towel
tower town toxic trace track tractor trade tradition
traffic tragedy trail train trait transaction transfer
transform transit translate transport trap trash
travel tray treasure treat treaty tree tremendous
trend trial triangle tribal tribe tribute trick
trillion trim trip triumph troop trophy tropical
trouble truck true truly trunk trust truth try
tube tuition tumble tunnel turkey turn turtle
tutor twelve twenty twice twin twist type typical
ultimate umbrella unable uncle under undergo
understand undertake unfair unfortunate uniform
union unique unit unite universal universe unknown
unless unlike unusual update upgrade uphold upon
upper upset urban urge urgent useful utilize
utter vacant vacation vaccine vacuum vague valid
valley valuable value van vanish vapor various
vary vast vegetable vehicle veil vein venture
venue verbal verdict verify version vessel
veteran veto via vibrate victim victory video
view vigorous village violate violence violet
virtual virtue virus visible vision visit visual
vital vivid vocal voice volcano volume volunteer
vote voucher voyage wagon waist wander want
ward warehouse warmth warn warrant warrior
wash waste watch water wave weakness wealth
weapon weave website wedding weekend weekly
weigh welcome welfare wet whale wheat wheel
whereas whisper whistle white whole wholesale
widespread widow width wild willing wind
window wine wing winter wipe wire wisdom wise
wish witness wolf woman wonder wood wool
workshop worry worse worship worth wound wrap
wrestle wrinkle wrist write wrong yacht yard
yearn yellow yesterday yield young youth
zebra zone
i his would me him your its us is are was were button click link app cart email password zip code column grid header footer heading icon audio skip settings account logout login signup subscribe download upload delete filter confirm cancel done loading warning info tutorial complex risky tap swipe scroll zoom inbox sidebar navbar breadcrumb checkbox dropdown toggle badge avatar toast popup modal tooltip embed iframe pixel responsive viewport navigation homepage webpage online offline username welcome forget forgot reset verify secure browser screen window mouse keyboard desktop laptop tablet mobile device wifi internet website web blog post comment reply feed follow like share tweet chat message send receive notification alert banner slider carousel menu submenu tab accordion collapse expand widget plugin theme layout template placeholder required optional disabled enabled active inactive hover focus blur submit enter escape space shift arrow
dont cant wont isnt arent wasnt werent hasnt havent hadnt doesnt didnt wouldnt
shouldnt couldnt mustnt lets thats whats hers ours yours theirs theres ive youre
youve youll theyre theyve theyll
`;

export const COMMON_WORDS: ReadonlySet<string> = new Set(
  WORDS.trim()
    .split(/\s+/)
    .map((w) => w.toLowerCase()),
);

/**
 * The word cover for the "new" situation: every word a newcomer would not know
 * is replaced with "[covered word]", the way an unfamiliar term blurs when you
 * skim. Short words and numbers pass through, and light stemming keeps plain
 * forms like "lessons" or "starting" from being covered.
 */
function stemCandidates(bare: string): string[] {
  const out = [bare];
  if (bare.endsWith("'s")) out.push(bare.slice(0, -2));
  if (bare.endsWith("s") && bare.length > 3) out.push(bare.slice(0, -1));
  if (bare.endsWith("es") && bare.length > 4) out.push(bare.slice(0, -2));
  if (bare.endsWith("ing") && bare.length > 5) {
    out.push(bare.slice(0, -3));
    out.push(bare.slice(0, -3) + "e");
  }
  if (bare.endsWith("ed") && bare.length > 4) {
    out.push(bare.slice(0, -2));
    out.push(bare.slice(0, -2) + "e");
  }
  return out;
}

export function coverWords(text: string): string {
  return text.replace(/[A-Za-z][A-Za-z'’-]*/g, (word) => {
    const bare = word.replace(/['’-]/g, "").toLowerCase();
    if (bare.length < 3) return word;
    return stemCandidates(bare).some((c) => COMMON_WORDS.has(c)) ? word : "[covered word]";
  });
}
