import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View, Linking } from 'react-native';
import { useRouter } from 'expo-router';
export default function HelpScreen() {
 const router=useRouter();
 const open=(url:string)=>void Linking.openURL(url);
 return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={s.content}>
  <Pressable onPress={()=>router.back()}><Text style={s.back}>← Back</Text></Pressable>
  <Text style={s.eyebrow}>WE'RE HERE TO HELP</Text><Text style={s.title}>Help & support</Text><Text style={s.sub}>Need help with your account, a booking, payment proof or a refund? Contact the Beaura team and include your booking reference when relevant.</Text>
  <Pressable style={s.card} onPress={()=>open('mailto:beaura.eg@gmail.com?subject=Beaura%20Support')}><Text style={s.cardEyebrow}>EMAIL SUPPORT</Text><Text style={s.cardTitle}>beaura.eg@gmail.com</Text><Text style={s.cardSub}>Tap to send us an email</Text></Pressable>
  <Pressable style={s.card} onPress={()=>open('https://instagram.com/beaura.eg')}><Text style={s.cardEyebrow}>INSTAGRAM</Text><Text style={s.cardTitle}>@beaura.eg</Text><Text style={s.cardSub}>Visit Beaura on Instagram</Text></Pressable>
  <Text style={s.heading}>Before contacting us</Text>
  {['For a booking question, include the booking reference shown in your booking details.','For a payment issue, include the payment date and transaction reference. Never send passwords, one-time codes or full card details.','For a cancellation or dispute, use the report or cancellation controls on the relevant booking when available.'].map((x,i)=><View key={i} style={s.tip}><Text style={s.tipText}>{x}</Text></View>)}
  <Text style={s.heading}>Useful pages</Text>
  <Pressable style={s.link} onPress={()=>router.push('/terms')}><Text style={s.linkText}>Terms & conditions</Text><Text style={s.arrow}>›</Text></Pressable>
  <Pressable style={s.link} onPress={()=>router.push('/privacy')}><Text style={s.linkText}>Privacy policy</Text><Text style={s.arrow}>›</Text></Pressable>
 </ScrollView></SafeAreaView>;
}
const s=StyleSheet.create({screen:{flex:1,backgroundColor:'#FAF8FF'},content:{padding:21,paddingBottom:45},back:{fontSize:12,color:'#8B50A9',marginBottom:24},eyebrow:{fontSize:10,letterSpacing:1.7,color:'#8B50A9',fontWeight:'700'},title:{fontSize:30,fontWeight:'800',color:'#171018',marginTop:8},sub:{fontSize:13,color:'#6F6077',lineHeight:21,marginTop:8,marginBottom:20},card:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:17,padding:17,marginBottom:11},cardEyebrow:{fontSize:9,letterSpacing:1.4,color:'#8B50A9',fontWeight:'800'},cardTitle:{fontSize:17,fontWeight:'800',color:'#171018',marginTop:8},cardSub:{fontSize:11,color:'#6F6077',marginTop:5},heading:{fontSize:18,fontWeight:'800',color:'#171018',marginTop:20,marginBottom:10},tip:{backgroundColor:'#F7EFFF',borderRadius:13,padding:14,marginBottom:8},tipText:{fontSize:12,color:'#6F6077',lineHeight:19},link:{backgroundColor:'#fff',borderWidth:1,borderColor:'#EADFF5',borderRadius:13,padding:15,marginBottom:8,flexDirection:'row',justifyContent:'space-between'},linkText:{fontSize:13,color:'#171018',fontWeight:'700'},arrow:{fontSize:19,color:'#A855F7'}});